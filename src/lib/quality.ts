"use client";
import { load, borderInfo } from "./cutout";
import { loadPoseImage } from "./pose";
import type { PhotoMeta } from "./types";

/**
 * Try-on accuracy depends mostly on the two input photos.
 * These checks catch the problems that most often spoil a result, before any credit is spent.
 */
export type Check = { id: string; ok: boolean | null; label: string; tip: string };

function pixels(img: HTMLImageElement, max = 256) {
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { px: ctx.getImageData(0, 0, w, h).data, w, h };
}

function brightness(px: Uint8ClampedArray) {
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  return sum / (px.length / 4);
}

/** Square crop as a data URL. Box is in image pixels and is clamped to the image. */
function crop(img: HTMLImageElement, cx: number, cy: number, size: number) {
  const s = Math.min(size, img.width, img.height);
  const x = Math.max(0, Math.min(img.width - s, cx - s / 2));
  const y = Math.max(0, Math.min(img.height - s, cy - s / 2));
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 320;
  c.getContext("2d")!.drawImage(img, x, y, s, s, 0, 0, 320, 320);
  return c.toDataURL("image/jpeg", 0.88);
}

/** Checks a photo of a person and works out what it's good for. */
export async function analyzePersonPhoto(src: string): Promise<PhotoMeta> {
  const img = await load(src);
  const { px } = pixels(img);
  const light = brightness(px);
  const checks: Check[] = [
    {
      id: "res",
      ok: img.height >= 900,
      label: "Sharp enough",
      tip: img.height >= 600 ? "A higher-resolution photo gives finer detail." : "This photo is small. Use one at least 900 px tall.",
    },
    { id: "light", ok: light > 70 && light < 215, label: "Well lit", tip: light <= 70 ? "Too dark. Stand facing a window or a bright light." : "Too bright. Avoid direct sun or flash glare." },
  ];
  let full = false;
  let bodyFrac = 0;
  // Default avatar: the top-centre of the photo.
  let avatar: string | null = crop(img, img.width / 2, Math.min(img.width, img.height) * 0.4, Math.min(img.width, img.height) * 0.7);
  let face = 0;
  try {
    const pose = await loadPoseImage();
    const res = pose.detect(img);
    const people = res.landmarks;
    res.close();
    const p = people[0];
    const vis = (i: number) => p?.[i]?.visibility ?? 0;
    const inFrame = (i: number) => vis(i) > 0.55 && p[i].y > 0 && p[i].y < 1 && p[i].x > 0 && p[i].x < 1;
    const toKnees = !!p && [0, 11, 12, 23, 24, 25, 26].every(inFrame);
    full = toKnees && [27, 28].every(inFrame);
    checks.unshift(
      { id: "one", ok: people.length === 1, label: "Just this person", tip: people.length === 0 ? "No person found. Use a clear photo of them." : "More than one person found. Crop to just them." },
      { id: "body", ok: toKnees, label: full ? "Full length, head to feet" : "Head to knees visible", tip: "Show at least head to knees. Full length is best for trousers and dresses." },
    );
    if (p && inFrame(11) && inFrame(12)) {
      const W = img.width, H = img.height;
      const sw = Math.hypot((p[12].x - p[11].x) * W, (p[12].y - p[11].y) * H);
      // Avatar: head and shoulders, centred on the face.
      const cx = vis(0) > 0.5 ? p[0].x * W : ((p[11].x + p[12].x) / 2) * W;
      const shY = ((p[11].y + p[12].y) / 2) * H;
      const size = Math.max(sw * 2.1, H * 0.16);
      avatar = crop(img, cx, shY - size * 0.18, size);
      face = Math.round(size);
      if (inFrame(23) && inFrame(24)) {
        const hipY = ((p[23].y + p[24].y) / 2) * H;
        const torso = Math.abs(hipY - shY) || 1;
        bodyFrac = torso / H;
        checks.push(
          { id: "front", ok: sw / torso > 0.55, label: "Facing the camera", tip: "Stand facing the camera, not turned to the side." },
          {
            id: "arms",
            ok: [[15, 23], [16, 24]].every(([wr, hp]) => vis(wr) < 0.4 || Math.abs(p[wr].x - p[hp].x) * W > sw * 0.12),
            label: "Arms slightly away from body",
            tip: "Keep arms a little away from your sides so the clothes can be drawn cleanly.",
          },
        );
      }
    }
  } catch {
    checks.unshift({ id: "pose", ok: null, label: "Body check unavailable", tip: "Couldn't load the body checker. Make sure the whole body is in frame." });
  }
  const passed = checks.filter((c) => c.ok === true).length;
  const failed = checks.filter((c) => c.ok === false).length;
  // Passing checks matters most; a larger body in frame gives finer detail.
  const score = passed * 10 - failed * 12 + Math.min(bodyFrac, 0.45) * 20 + (full ? 4 : 0);
  return { full, score, avatar, face, checks };
}

/** Same checks, as a plain list (used where only the checklist is shown). */
export const checkPersonPhoto = async (src: string) => (await analyzePersonPhoto(src)).checks;

export async function checkGarmentPhoto(src: string): Promise<Check[]> {
  const img = await load(src);
  const { px, w, h } = pixels(img);
  const light = brightness(px);
  const { plain } = borderInfo(px, w, h);
  const checks: Check[] = [
    { id: "res", ok: Math.min(img.width, img.height) >= 500, label: "Sharp enough", tip: "Use a photo at least 500 px on its shortest side." },
    { id: "plain", ok: plain > 0.8, label: "Plain background", tip: "Lay it on a bed, floor or wall of one colour so nothing else is in the photo." },
    { id: "light", ok: light > 60, label: "Well lit", tip: "Too dark. Photograph it in daylight so colours stay true." },
  ];
  if (plain > 0.8) {
    const items = countItems(px, w, h);
    checks.push({ id: "single", ok: items <= 1, label: "One piece only", tip: "There seem to be several items in this photo. Crop it to just this piece, or the try-on may refuse it." });
  }
  try {
    const pose = await loadPoseImage();
    const res = pose.detect(img);
    const found = res.landmarks.length > 0;
    res.close();
    checks.push({
      id: "alone",
      ok: !found,
      label: "Garment on its own",
      tip: "Someone is wearing it. A photo of just the garment, laid flat or on a hanger, gives the most accurate result.",
    });
  } catch {
    /* body checker unavailable: skip this check */
  }
  return checks;
}

/** Roughly how many separate items sit on a plain background (big blobs that don't touch). */
function countItems(px: Uint8ClampedArray, w: number, h: number) {
  const { bg } = borderInfo(px, w, h);
  const S = 96, k = Math.max(w, h) / S;
  const W = Math.max(1, Math.round(w / k)), H = Math.max(1, Math.round(h / k));
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (Math.min(h - 1, Math.floor(y * k)) * w + Math.min(w - 1, Math.floor(x * k))) * 4;
      mask[y * W + x] = Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 60 ? 1 : 0;
    }
  const seen = new Uint8Array(W * H);
  const sizes: number[] = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || seen[i]) continue;
    let n = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      n++;
      const x = j % W, y = (j / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const q = ny * W + nx;
        if (mask[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    sizes.push(n);
  }
  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  return sizes.filter((n) => n / total > 0.12).length;
}

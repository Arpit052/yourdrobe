"use client";

/**
 * Lift a garment off a plain background so it can float in the carousel.
 * Returns null when the background isn't plain enough to cut cleanly; the UI then shows the photo on a tile.
 */
/**
 * How a garment photo is shown:
 * - "cut": background removed, the garment floats (transparent PNG)
 * - "flat": plain background, but too close to the garment's colour to cut safely; the background is
 *   white-balanced to pure white so it vanishes on a light surface with multiply blending
 * - "photo": busy background; shown as a framed photo
 */
export type Display = { src: string; mode: "cut" | "flat" | "photo" };

const cache = new Map<string, Promise<Display>>();

export function getDisplay(key: string, src: string): Promise<Display> {
  if (!cache.has(key)) cache.set(key, build(src).catch(() => ({ src, mode: "photo" as const })));
  return cache.get(key)!;
}

/** Older callers: the cut-out PNG, or null when the photo can't be cut. */
export const getCutout = async (key: string, src: string) => {
  const d = await getDisplay(key, src);
  return d.mode === "cut" ? d.src : null;
};

/**
 * Divide every pixel by the background colour, so the background becomes pure white,
 * then crop to the garment (with a little margin) so it fills the plinth.
 */
function whiten(img: HTMLImageElement, bg: [number, number, number]): string {
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  const k = bg.map((v) => 255 / Math.max(v, 1));
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let i = 0, p = 0; i < d.data.length; i += 4, p++) {
    const r = Math.min(255, d.data[i] * k[0]), g = Math.min(255, d.data[i + 1] * k[1]), b = Math.min(255, d.data[i + 2] * k[2]);
    d.data[i] = r;
    d.data[i + 1] = g;
    d.data[i + 2] = b;
    // Anything clearly darker than white is garment (or its shadow).
    if (765 - r - g - b > 36) {
      const x = p % w, y = (p / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  ctx.putImageData(d, 0, 0);
  if (maxX <= minX || maxY <= minY) return c.toDataURL("image/jpeg", 0.92);
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.05);
  const x0 = Math.max(0, minX - pad), y0 = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad) - x0, ch = Math.min(h, maxY + pad) - y0;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
  return out.toDataURL("image/jpeg", 0.92);
}

export function load(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = rej;
    el.src = src;
  });
}

export type BgInfo = { plain: number; bg: [number, number, number] };

/** How uniform the border is (0..1) and its typical colour. */
export function borderInfo(px: Uint8ClampedArray, w: number, h: number): BgInfo {
  const border: number[][] = [];
  const at = (x: number, y: number) => {
    const o = (y * w + x) * 4;
    return [px[o], px[o + 1], px[o + 2]];
  };
  for (let x = 0; x < w; x += 2) border.push(at(x, 0), at(x, h - 1));
  for (let y = 0; y < h; y += 2) border.push(at(0, y), at(w - 1, y));
  const med = (i: number) => {
    const s = border.map((b) => b[i]).sort((a, b) => a - b);
    return s[s.length >> 1];
  };
  const bg: [number, number, number] = [med(0), med(1), med(2)];
  const near = border.filter((b) => Math.abs(b[0] - bg[0]) + Math.abs(b[1] - bg[1]) + Math.abs(b[2] - bg[2]) < 90).length;
  return { plain: near / border.length, bg };
}

async function build(src: string): Promise<Display> {
  const img = await load(src);
  const s = Math.min(1, 560 / Math.max(img.width, img.height));
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const { plain, bg } = borderInfo(px, w, h);
  if (plain < 0.82) return { src, mode: "photo" };

  const tol = 34 * 3;
  // If the garment itself is close to the background colour (a cream sweater on a light grey wall),
  // a flood fill would eat into it. Check the middle of the photo, and if much of it looks like
  // background, don't cut at all: the photo is shown whole instead.
  let centre = 0, centreLike = 0;
  for (let y = Math.floor(h * 0.28); y < h * 0.72; y++) {
    for (let x = Math.floor(w * 0.28); x < w * 0.72; x++) {
      const o = (y * w + x) * 4;
      centre++;
      if (Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) < tol) centreLike++;
    }
  }
  if (centreLike / centre > 0.12) return { src: whiten(img, bg), mode: "flat" };
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const near = (i: number) => {
    const o = i * 4;
    return Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) < tol;
  };
  for (let x = 0; x < w; x++) stack.push(x, x + (h - 1) * w);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || !near(i)) continue;
    seen[i] = 1;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  let minX = w, minY = h, maxX = 0, maxY = 0, kept = 0;
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) {
      px[i * 4 + 3] = 0;
      continue;
    }
    kept++;
    const x = i % w, y = (i / w) | 0;
    const edge = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (i >= w && seen[i - w]) || (i < w * (h - 1) && seen[i + w]);
    if (edge) px[i * 4 + 3] = 140;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // Nothing left, or the "garment" is almost the whole frame: don't trust the cut.
  if (kept < w * h * 0.04 || kept > w * h * 0.92) return { src: whiten(img, bg), mode: "flat" };
  ctx.putImageData(data, 0, 0);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
  return { src: out.toDataURL("image/png"), mode: "cut" };
}

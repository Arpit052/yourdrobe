"use client";
import { load } from "./cutout";

/**
 * A try-on redraws the whole photo, not just the clothes: the pose and framing stay exactly in place, but
 * faces, hands and backgrounds come back softer than the original. This finds what really changed (the new
 * clothes, and the skin they reveal or cover) and puts the person's own pixels back everywhere else.
 * When it can't be sure what changed, it leaves the result exactly as it came.
 */

/** Long side of the small copies used to compare the two photos. */
const SIDE = 480;

/** Mean over a (2r+1) square around every pixel. */
function blur(src: Float32Array, w: number, h: number, r: number) {
  const mid = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let sum = 0, n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) { sum += src[y * w + x + r]; n++; }
      if (x - r - 1 >= 0) { sum -= src[y * w + x - r - 1]; n--; }
      if (x >= 0) mid[y * w + x] = sum / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0, n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) { sum += mid[(y + r) * w + x]; n++; }
      if (y - r - 1 >= 0) { sum -= mid[(y - r - 1) * w + x]; n--; }
      if (y >= 0) out[y * w + x] = sum / n;
    }
  }
  return out;
}

/** Convex hull (monotone chain), as a list of [x, y]. */
function hull(pts: [number, number][]) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const s: [number, number][] = [];
    for (const p of list) {
      while (s.length > 1 && turn(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop();
      s.push(p);
    }
    return s.slice(0, -1);
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/**
 * How much of the try-on to keep at each pixel (0 to 1), or null when it isn't safe to restore anything.
 * `a` is the photo before, `b` the try-on, both RGBA at w × h. `small` is true for accessories.
 */
export function changeMask(a: Uint8ClampedArray, b: Uint8ClampedArray, w: number, h: number, small = false): Float32Array | null {
  const N = w * h;
  // 1. Colour difference, ignoring fine noise.
  const diff = new Float32Array(N);
  for (let c = 0; c < 3; c++) {
    const d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = b[i * 4 + c] - a[i * 4 + c];
    const s = blur(d, w, h, 2);
    for (let i = 0; i < N; i++) diff[i] = Math.max(diff[i], Math.abs(s[i]));
  }
  // 2. Does the detail (folds, seams, prints) still line up? Redrawn clothes don't match, even in the same colour.
  const la = new Float32Array(N), lb = new Float32Array(N), aa = new Float32Array(N), bb = new Float32Array(N), ab = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    la[i] = 0.3 * a[i * 4] + 0.59 * a[i * 4 + 1] + 0.11 * a[i * 4 + 2];
    lb[i] = 0.3 * b[i * 4] + 0.59 * b[i * 4 + 1] + 0.11 * b[i * 4 + 2];
    aa[i] = la[i] * la[i];
    bb[i] = lb[i] * lb[i];
    ab[i] = la[i] * lb[i];
  }
  const R = 5;
  const ma = blur(la, w, h, R), mb = blur(lb, w, h, R), saa = blur(aa, w, h, R), sbb = blur(bb, w, h, R), sab = blur(ab, w, h, R);
  const changed = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const va = saa[i] - ma[i] * ma[i], vb = sbb[i] - mb[i] * mb[i];
    const match = (sab[i] - ma[i] * mb[i]) / Math.sqrt(Math.max(va * vb, 1e-3));
    changed[i] = diff[i] > 14 || (Math.max(va, vb) > 12 && match < 0.6) ? 1 : 0;
  }
  // 3. Group what changed. The large areas are the clothes: keep everything inside their outline.
  const label = new Int32Array(N);
  const big: number[] = [];
  let biggest = 0, id = 0;
  const keep = new Uint8Array(N);
  const stack: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!changed[i] || label[i]) continue;
    const members: number[] = [];
    label[i] = ++id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!;
      members.push(j);
      const x = j % w;
      for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
        if (q >= 0 && q < N && changed[q] && !label[q]) {
          label[q] = id;
          stack.push(q);
        }
    }
    biggest = Math.max(biggest, members.length);
    if (members.length < N * 0.0002) continue; // specks of noise
    for (const j of members) keep[j] = 1;
    if (members.length > N * 0.004) for (const j of members) big.push(j);
  }
  // Clothes always change a clear area. Less than that means the change was too subtle to find reliably.
  if (biggest < N * (small ? 0.0006 : 0.02)) return null;
  if (big.length && !small) {
    const poly = hull(big.map((j) => [j % w, (j / w) | 0] as [number, number]));
    for (let y = 0; y < h; y++) {
      let x0 = Infinity, x1 = -Infinity;
      for (let k = 0; k < poly.length; k++) {
        const [px, py] = poly[k], [qx, qy] = poly[(k + 1) % poly.length];
        if ((py <= y && qy >= y) || (qy <= y && py >= y)) {
          const xs = py === qy ? [px, qx] : [px + ((y - py) * (qx - px)) / (qy - py)];
          for (const x of xs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
        }
      }
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(w - 1, Math.ceil(x1)); x++) keep[y * w + x] = 1;
    }
  }
  // 4. A margin around it, then a soft edge that starts outside the clothes.
  let m = new Float32Array(N);
  for (let i = 0; i < N; i++) m[i] = keep[i];
  m = blur(m, w, h, 6);
  let area = 0;
  for (let i = 0; i < N; i++) {
    m[i] = m[i] > 0.004 ? 1 : 0;
    area += m[i];
  }
  // Nearly everything changed: the photo was reframed, so there is nothing to line up.
  if (area > N * 0.8) return null;
  m = blur(blur(m, w, h, 2), w, h, 2);
  return m;
}

/** The try-on with the person's own face, hands and background put back. `before` is the photo it was made from. */
export async function restoreOriginal(before: string, result: string, small = false): Promise<string> {
  const [a, b] = await Promise.all([load(before), load(result)]);
  // Different shape: Clothsy reframed the photo, so the pixels don't line up.
  if (Math.abs(a.width / a.height / (b.width / b.height) - 1) > 0.01) return result;
  const s = SIDE / Math.max(a.width, a.height);
  const w = Math.round(a.width * s), h = Math.round(a.height * s);
  const read = (img: HTMLImageElement) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const mask = changeMask(read(a), read(b), w, h, small);
  if (!mask) return result;

  const sheet = (cw: number, ch: number) => {
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    return [c, ctx] as const;
  };
  const [mc, mx] = sheet(w, h);
  const md = mx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) md.data[i * 4 + 3] = Math.round(mask[i] * 255);
  mx.putImageData(md, 0, 0);
  // Work at whichever photo is larger, so neither loses detail.
  const [W, H] = a.width >= b.width ? [a.width, a.height] : [b.width, b.height];
  const [clothes, cx] = sheet(W, H);
  cx.drawImage(b, 0, 0, W, H);
  cx.globalCompositeOperation = "destination-in";
  cx.drawImage(mc, 0, 0, W, H);
  const [out, ox] = sheet(W, H);
  ox.drawImage(a, 0, 0, W, H);
  ox.drawImage(clothes, 0, 0);
  return out.toDataURL("image/jpeg", 0.95);
}

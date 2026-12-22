"use client";
import { borderInfo, load } from "./cutout";

/**
 * Crop a garment photo to the garment, keeping a small margin and its own background.
 * Product photos often show the garment small in a big empty frame (or inside a grey box);
 * filling the frame gives the try-on more pixels of fabric, print and seams to work from.
 * Returns the photo unchanged when the background isn't plain, or the garment already fills it.
 */
export async function frameGarment(src: string, max = 1600): Promise<string> {
  const img = await load(src);
  // Find the garment on a small copy.
  const s = Math.min(1, 480 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const { plain, bg } = borderInfo(px, w, h);
  if (plain < 0.85) return src; // busy background: leave it alone

  // Accuracy first: if the garment is close in colour to the background (a cream sweater on white),
  // its edges can't be found reliably, so never crop: a cut-off sleeve would ruin the try-on.
  const ci = ((h >> 1) * w + (w >> 1)) * 4;
  let centre = 0;
  for (let dy = -6; dy <= 6; dy += 3)
    for (let dx = -6; dx <= 6; dx += 3) {
      const o = ci + (dy * w + dx) * 4;
      centre += Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]);
    }
  if (centre / 25 < 80) return src;

  // Rows and columns that hold enough "not background" pixels.
  // A low threshold, so faint edges, shadows of seams and thin straps all count as garment.
  const far = (o: number) => Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 30;
  const rows = new Array(h).fill(0), cols = new Array(w).fill(0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (far((y * w + x) * 4)) {
        rows[y]++;
        cols[x]++;
      }
  const edge = (arr: number[], len: number, need: number) => {
    let a = 0, b = len - 1;
    while (a < len && arr[a] < need) a++;
    while (b > a && arr[b] < need) b--;
    return [a, b] as const;
  };
  const [top, bottom] = edge(rows, h, 2);
  const [left, right] = edge(cols, w, 2);
  if (bottom - top < h * 0.2 || right - left < w * 0.2) return src; // nothing clear found

  // A generous 10% margin, then back to full-size coordinates.
  const mx = (right - left) * 0.1, my = (bottom - top) * 0.1;
  let x0 = Math.max(0, left - mx), y0 = Math.max(0, top - my);
  let x1 = Math.min(w, right + mx), y1 = Math.min(h, bottom + my);
  // Already fills the frame: nothing to gain.
  if ((x1 - x0) * (y1 - y0) > w * h * 0.82) return src;
  x0 /= s; y0 /= s; x1 /= s; y1 /= s;

  const cw = x1 - x0, ch = y1 - y0;
  const k = Math.min(1, max / Math.max(cw, ch));
  const out = document.createElement("canvas");
  out.width = Math.round(cw * k);
  out.height = Math.round(ch * k);
  const o = out.getContext("2d")!;
  o.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
  o.fillRect(0, 0, out.width, out.height);
  o.drawImage(img, x0, y0, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", 0.93);
}

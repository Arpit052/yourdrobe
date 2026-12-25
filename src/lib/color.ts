"use client";
import { COLORS, COLOR_HEX, type Color } from "./types";
import { borderInfo, load } from "./cutout";

const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PALETTE = COLORS.filter((c) => c !== "multi").map((c) => ({ c, rgb: hex(COLOR_HEX[c]) }));

/** Guess a garment's main colour: ignore the background, vote each pixel to the nearest named colour. */
export async function detectColor(src: string): Promise<Color | null> {
  const img = await load(src);
  const s = Math.min(1, 96 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const { bg, plain } = borderInfo(px, w, h);
  const votes = new Map<Color, number>();
  let counted = 0, red = 0, green = 0, blue = 0;
  for (let y = Math.floor(h * 0.08); y < h * 0.92; y++) {
    for (let x = Math.floor(w * 0.08); x < w * 0.92; x++) {
      const o = (y * w + x) * 4;
      const r = px[o], g = px[o + 1], b = px[o + 2];
      if (plain > 0.6 && Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) < 70) continue;
      let best = PALETTE[0], bd = Infinity;
      for (const p of PALETTE) {
        // weighted distance, closer to how eyes compare colours
        const d = 2 * (r - p.rgb[0]) ** 2 + 4 * (g - p.rgb[1]) ** 2 + 3 * (b - p.rgb[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      votes.set(best.c, (votes.get(best.c) ?? 0) + 1);
      counted++;
      red += r;
      green += g;
      blue += b;
    }
  }
  if (counted < 30) return null;
  const sorted = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const [top, n1] = sorted[0];
  const n2 = sorted[1]?.[1] ?? 0;
  // Several strong colours and no clear winner: call it multi.
  if (n1 / counted < 0.3 && n2 / counted > 0.18) return "multi";
  // Washed denim is pale enough to sit nearest grey, but its blue tint gives it away.
  if (top === "grey" && (blue - red) / counted > 12) return (red + green + blue) / counted / 3 > 145 ? "sky blue" : "denim";
  return top;
}

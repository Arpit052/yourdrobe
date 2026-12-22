"use client";
import type { Category, Color, Garment, Occasion } from "./types";
import { uid } from "./store";

// Simple flat illustrations so the app can be explored before you photograph your own clothes.
// For real try-ons, replace these with photos of actual garments.
const shapes: Record<string, (fill: string, accent: string) => string> = {
  tee: (f, a) =>
    `<path d="M150 90 L210 70 Q256 110 302 70 L362 90 L420 160 L370 200 L350 180 L350 430 L162 430 L162 180 L142 200 L92 160 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M210 70 Q256 120 302 70" fill="none" stroke="${a}" stroke-width="4"/>`,
  shirt: (f, a) =>
    `<path d="M150 90 L220 66 L256 110 L292 66 L362 90 L430 230 L385 250 L350 190 L350 440 L162 440 L162 190 L127 250 L82 230 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M220 66 L256 130 L292 66 M256 130 L256 440" fill="none" stroke="${a}" stroke-width="4"/>${[170, 230, 290, 350].map((y) => `<circle cx="256" cy="${y}" r="5" fill="${a}"/>`).join("")}`,
  jeans: (f, a) =>
    `<path d="M170 60 L342 60 L362 450 L276 450 L256 170 L236 450 L150 450 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M170 92 L342 92 M200 92 Q205 130 180 140 M312 92 Q307 130 332 140" fill="none" stroke="${a}" stroke-width="4"/>`,
  skirt: (f, a) =>
    `<path d="M190 90 L322 90 L392 410 L120 410 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M190 120 L322 120 M220 120 L180 410 M256 120 L256 410 M292 120 L332 410" fill="none" stroke="${a}" stroke-width="3" opacity=".6"/>`,
  dress: (f, a) =>
    `<path d="M200 60 L230 60 Q256 95 282 60 L312 60 L322 170 L300 210 L400 450 L112 450 L212 210 L190 170 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M200 210 L312 210" stroke="${a}" stroke-width="5"/>`,
  jacket: (f, a) =>
    `<path d="M150 80 L222 60 L256 150 L290 60 L362 80 L435 260 L390 280 L352 200 L352 450 L160 450 L160 200 L122 280 L77 260 Z" fill="${f}" stroke="${a}" stroke-width="4"/><path d="M222 60 L240 200 L256 150 L272 200 L290 60 M256 150 L256 450" fill="none" stroke="${a}" stroke-width="4"/><rect x="185" y="320" width="45" height="8" fill="${a}"/><rect x="282" y="320" width="45" height="8" fill="${a}"/>`,
};

type Sample = { title: string; kind: string; shape: string; category: Category; color: Color; fill: string; accent: string; occasions: Occasion[] };

const SAMPLES: Sample[] = [
  { title: "White tee", kind: "T-shirt", shape: "tee", category: "top", color: "white", fill: "#f6f4ef", accent: "#b9b3a7", occasions: ["casual", "college"] },
  { title: "Black tee", kind: "T-shirt", shape: "tee", category: "top", color: "black", fill: "#232323", accent: "#555", occasions: ["casual", "college", "party"] },
  { title: "Blue oxford shirt", kind: "Shirt", shape: "shirt", category: "top", color: "blue", fill: "#8fb0d9", accent: "#4e6f99", occasions: ["college", "work"] },
  { title: "Maroon shirt", kind: "Shirt", shape: "shirt", category: "top", color: "maroon", fill: "#7a2433", accent: "#4a1420", occasions: ["work", "party"] },
  { title: "Blue jeans", kind: "Jeans", shape: "jeans", category: "bottom", color: "denim", fill: "#4a6a96", accent: "#2c4366", occasions: ["casual", "college", "party"] },
  { title: "Beige chinos", kind: "Chinos", shape: "jeans", category: "bottom", color: "beige", fill: "#d8c4a0", accent: "#a38d66", occasions: ["college", "work"] },
  { title: "Black skirt", kind: "Skirt", shape: "skirt", category: "bottom", color: "black", fill: "#2a2a2a", accent: "#5a5a5a", occasions: ["work", "party"] },
  { title: "Olive summer dress", kind: "Dress", shape: "dress", category: "dress", color: "olive", fill: "#7b8455", accent: "#4e5534", occasions: ["casual", "party"] },
  { title: "Denim jacket", kind: "Denim jacket", shape: "jacket", category: "layer", color: "denim", fill: "#5b7fae", accent: "#33507a", occasions: ["casual", "college", "party"] },
  { title: "Grey blazer", kind: "Blazer", shape: "jacket", category: "layer", color: "grey", fill: "#8d8f93", accent: "#55575b", occasions: ["work", "party"] },
];

function svgToJpeg(svg: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0, 512, 512);
      resolve(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = reject;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

const daysAgo = (now: number, day: number, d: number | null) => (d === null ? null : now - d * day);

export async function makeSampleCloset(): Promise<Garment[]> {
  const now = Date.now();
  const DAY = 86400000;
  return Promise.all(
    SAMPLES.map(async (s, i) => ({
      id: uid(),
      title: s.title,
      category: s.category,
      kind: s.kind,
      color: s.color,
      occasions: s.occasions,
      image: await svgToJpeg(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${shapes[s.shape](s.fill, s.accent)}</svg>`,
      ),
      // a believable wear history so suggestions have something to work with
      wearCount: [9, 6, 2, 0, 12, 3, 1, 0, 4, 1][i],
      lastWorn: daysAgo(now, DAY, [2, 5, 30, null, 1, 18, 45, null, 9, 60][i]),
      addedAt: now - i * 1000,
    })),
  );
}

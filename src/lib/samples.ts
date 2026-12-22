"use client";
import type { Category, Color, Garment, Occasion } from "./types";
import { uid } from "./store";

// Product-style illustrations so the app can be explored before you photograph your own clothes:
// soft studio light, fabric texture, folds and stitching. For real try-ons, use photos of actual garments.

/** Lighten (amt > 0) or darken (amt < 0) a hex colour. */
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(Math.min(255, Math.max(0, amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Shared defs: light falling from the top left, a fabric grain, and a soft contact shadow. */
const defs = (f: string, weave: "knit" | "twill" | "plain") => `<defs>
  <linearGradient id="light" x1="0.15" y1="0" x2="0.85" y2="1">
    <stop offset="0" stop-color="${shade(f, 0.22)}"/><stop offset="0.55" stop-color="${f}"/><stop offset="1" stop-color="${shade(f, -0.28)}"/>
  </linearGradient>
  <radialGradient id="sheen" cx="0.35" cy="0.25" r="0.6"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="${weave === "twill" ? "0.9 0.25" : weave === "knit" ? "0.55" : "1.2"}" numOctaves="2" seed="4"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${weave === "plain" ? 0.1 : 0.18} 0"/>
    <feComposite in2="SourceGraphic" operator="in"/>
    <feBlend in="SourceGraphic" mode="multiply"/>
  </filter>
  <filter id="soft"><feGaussianBlur stdDeviation="10"/></filter>
</defs>
<ellipse cx="256" cy="470" rx="150" ry="16" fill="#000" opacity=".16" filter="url(#soft)"/>`;

/** A garment body: filled with light and grain, then a sheen on top. */
const body = (d: string, f: string) =>
  `<path d="${d}" fill="url(#light)" filter="url(#grain)" stroke="${shade(f, -0.35)}" stroke-width="2.5" stroke-linejoin="round"/><path d="${d}" fill="url(#sheen)"/>`;
const fold = (d: string, w = 6, o = 0.18) => `<path d="${d}" fill="none" stroke="#000" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round" filter="url(#soft)"/>`;
const stitch = (d: string, c: string) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round" opacity=".7"/>`;

const shapes: Record<string, (f: string, a: string) => string> = {
  tee: (f) => {
    const d = "M150 92 L212 70 Q256 104 300 70 L362 92 L424 160 L374 204 L352 186 L352 436 L160 436 L160 186 L138 204 L88 160 Z";
    return `${defs(f, "knit")}${body(d, f)}
      <path d="M212 70 Q256 118 300 70 Q256 96 212 70Z" fill="${shade(f, -0.3)}"/>
      <path d="M208 72 Q256 126 304 72" fill="none" stroke="${shade(f, -0.12)}" stroke-width="10" stroke-linecap="round"/>
      ${fold("M190 230 Q200 320 186 410")}${fold("M318 250 Q306 330 322 420", 5, 0.14)}${fold("M160 186 Q180 200 176 230", 5, 0.2)}
      ${stitch("M162 420 L350 420", shade(f, -0.4))}${stitch("M100 168 L146 210", shade(f, -0.4))}${stitch("M412 168 L366 210", shade(f, -0.4))}`;
  },
  shirt: (f, a) => {
    const d = "M150 92 L222 66 L256 112 L290 66 L362 92 L432 232 L388 252 L352 194 L352 444 L160 444 L160 194 L124 252 L80 232 Z";
    return `${defs(f, "plain")}${body(d, f)}
      <path d="M222 66 L256 112 L236 150 L204 84Z" fill="${shade(f, 0.12)}" stroke="${shade(f, -0.35)}" stroke-width="2"/>
      <path d="M290 66 L256 112 L276 150 L308 84Z" fill="${shade(f, 0.05)}" stroke="${shade(f, -0.35)}" stroke-width="2"/>
      <path d="M250 112 L250 444 M262 112 L262 444" stroke="${shade(f, -0.25)}" stroke-width="2"/>
      ${[170, 230, 290, 350, 410].map((y) => `<circle cx="256" cy="${y}" r="6" fill="${shade(a, 0.5)}" stroke="${shade(a, -0.2)}" stroke-width="1.5"/>`).join("")}
      <path d="M188 200 h44 v40 h-44z" fill="none" stroke="${shade(f, -0.3)}" stroke-width="2"/>
      ${fold("M196 260 Q206 350 190 430")}${fold("M318 270 Q308 350 324 432", 5, 0.14)}
      ${stitch("M94 226 L130 244", shade(f, -0.4))}${stitch("M418 226 L382 244", shade(f, -0.4))}`;
  },
  jeans: (f) => {
    const d = "M170 62 L342 62 L364 452 L278 452 L256 176 L234 452 L148 452 Z";
    return `${defs(f, "twill")}${body(d, f)}
      <path d="M170 62 L342 62 L344 96 L168 96Z" fill="${shade(f, -0.12)}" stroke="${shade(f, -0.4)}" stroke-width="2"/>
      ${stitch("M172 90 L340 90", "#d9a441")}${stitch("M256 96 L256 176", "#d9a441")}
      ${stitch("M196 96 Q204 136 176 148", "#d9a441")}${stitch("M316 96 Q308 136 336 148", "#d9a441")}
      ${stitch("M200 120 L188 440", "#d9a441")}${stitch("M312 120 L324 440", "#d9a441")}
      <circle cx="256" cy="80" r="6" fill="#c9a24a" stroke="#8a6a26"/>
      ${fold("M190 260 Q200 300 186 330", 5, 0.16)}${fold("M322 250 Q312 300 326 340", 5, 0.16)}
      <path d="M150 432 L234 432 M278 432 L362 432" stroke="${shade(f, 0.25)}" stroke-width="6" opacity=".5"/>`;
  },
  skirt: (f) => {
    const d = "M190 92 L322 92 L396 412 L116 412 Z";
    return `${defs(f, "plain")}${body(d, f)}
      <path d="M190 92 L322 92 L326 124 L186 124Z" fill="${shade(f, 0.1)}" stroke="${shade(f, -0.35)}" stroke-width="2"/>
      ${fold("M226 124 L190 410", 7, 0.22)}${fold("M256 124 L256 410", 5, 0.14)}${fold("M288 124 L326 410", 7, 0.22)}
      ${stitch("M120 398 L392 398", shade(f, 0.4))}`;
  },
  dress: (f) => {
    const d = "M200 62 L230 62 Q256 96 282 62 L312 62 L324 172 L302 212 L402 452 L110 452 L210 212 L188 172 Z";
    return `${defs(f, "plain")}${body(d, f)}
      <path d="M204 212 Q256 226 308 212 L304 226 Q256 240 208 226Z" fill="${shade(f, -0.25)}"/>
      ${fold("M236 240 L190 448", 8, 0.2)}${fold("M256 240 L256 448", 5, 0.12)}${fold("M276 240 L322 448", 8, 0.2)}
      ${stitch("M116 438 L396 438", shade(f, 0.35))}`;
  },
  jacket: (f, a) => {
    const d = "M150 82 L222 62 L256 152 L290 62 L362 82 L436 262 L390 282 L354 202 L354 452 L158 452 L158 202 L122 282 L76 262 Z";
    return `${defs(f, a === "#33507a" ? "twill" : "plain")}${body(d, f)}
      <path d="M222 62 L244 206 L256 152Z" fill="${shade(f, 0.15)}" stroke="${shade(f, -0.4)}" stroke-width="2"/>
      <path d="M290 62 L268 206 L256 152Z" fill="${shade(f, 0.05)}" stroke="${shade(f, -0.4)}" stroke-width="2"/>
      <path d="M256 152 L256 452" stroke="${shade(f, -0.35)}" stroke-width="3"/>
      ${[250, 320, 390].map((y) => `<circle cx="272" cy="${y}" r="6" fill="${shade(a, 0.3)}" stroke="${shade(a, -0.3)}"/>`).join("")}
      <path d="M182 318 h52 M282 318 h52" stroke="${shade(f, -0.4)}" stroke-width="3"/>
      ${stitch("M162 430 L350 430", shade(f, 0.35))}${stitch("M180 214 L238 214", shade(f, 0.35))}${stitch("M274 214 L332 214", shade(f, 0.35))}
      ${fold("M196 250 Q206 350 190 440", 6, 0.18)}${fold("M330 260 Q320 350 334 440", 5, 0.14)}`;
  },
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

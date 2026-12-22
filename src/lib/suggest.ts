import { COLOR_HEX, NEUTRALS, guessKind, type Category, type Color, type Garment, type Occasion, type Person } from "./types";
import { styleOf } from "./style";

/**
 * The stylist: recommends a few outfits from the closet, the way a person with an eye for clothes would.
 * Nothing here is random. Every outfit is scored on colour, how dressy each piece is, whether the styles
 * belong together, fit, prints, and what hasn't been worn lately; only the best few are shown, each with
 * the reason it works.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Order for layered try-on: inner pieces first, jacket after, then shoes and accessories. */
export function layerOrder(items: Garment[]) {
  const rank: Record<Category, number> = { bottom: 0, dress: 0, top: 1, layer: 2, shoes: 3, accessory: 4 };
  return [...items].sort((a, b) => rank[a.category] - rank[b.category]);
}

const kindOf = (g: Garment) => g.kind || guessKind(g.title) || "";

/* ---------------- How dressy each type is: 0 = loungewear, 4 = formal ---------------- */
const FORMALITY: Record<string, number> = {
  "T-shirt": 1, Shirt: 3, Polo: 2, Sweater: 2.5, Sweatshirt: 1, Hoodie: 0.5, Kurta: 3, "Crop top": 1.5, "Tank top": 0.5, Blouse: 3, Top: 1.5,
  Jeans: 1.5, Trousers: 3.5, Chinos: 2.5, "Cargo pants": 1, Joggers: 0.5, Shorts: 0.5, Skirt: 2, Leggings: 0.5, Palazzo: 2,
  Dress: 2, "Maxi dress": 2, Jumpsuit: 2, "Co-ord set": 2, Saree: 3.5, Lehenga: 4, Gown: 4, Anarkali: 3.5,
  Jacket: 1.5, "Denim jacket": 1, "Leather jacket": 2, Blazer: 3.5, Coat: 3, Bomber: 1, Cardigan: 2, Shrug: 1.5, Overshirt: 1.5,
  Sneakers: 1, Shoes: 3.5, Loafers: 3, Boots: 2, Sandals: 1, Heels: 3.5, Flats: 2, Slides: 0,
};
const DRESSY = /\b(satin|silk|velvet|sequin|lace|embroidered|embellished|linen|tailored|pleated|formal|oxford)\b/i;
const LOUD = /\b(graphic|print(ed)?|logo|slogan|cartoon|jersey|varsity|distressed|ripped|tie[- ]?dye|camo|check(ed)?|plaid|stripe[sd]?|floral)\b|\d{2}/i;
function formality(g: Garment) {
  const base = FORMALITY[kindOf(g)] ?? 1.5;
  return Math.min(4, base + (DRESSY.test(g.title) ? 0.5 : 0) - (LOUD.test(g.title) ? 0.5 : 0) - (g.fit === "Oversized" || g.fit === "Baggy" ? 0.3 : 0));
}

/* ---------------- Pairs that don't belong together ---------------- */
const CLASH: [string, string][] = [
  ["Blazer", "Joggers"], ["Blazer", "Shorts"], ["Blazer", "Hoodie"], ["Blazer", "Tank top"], ["Blazer", "Sweatshirt"],
  ["Kurta", "Shorts"], ["Kurta", "Joggers"], ["Kurta", "Cargo pants"], ["Kurta", "Leather jacket"], ["Kurta", "Bomber"], ["Kurta", "Blazer"],
  ["Coat", "Shorts"], ["Hoodie", "Trousers"], ["Tank top", "Trousers"], ["Shirt", "Joggers"], ["Blouse", "Joggers"],
  ["Shoes", "Shorts"], ["Shoes", "Joggers"], ["Heels", "Joggers"], ["Loafers", "Joggers"], ["Slides", "Trousers"], ["Slides", "Blazer"],
  ["Crop top", "Trousers"],
];
const clashes = (a: string, b: string) => CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/* ---------------- Colour ---------------- */
function hsl(c: Color) {
  const hex = COLOR_HEX[c];
  if (!hex.startsWith("#")) return null;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { h, s, l };
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const neutral = (c: Color) => NEUTRALS.includes(c);
// Combinations stylists reach for again and again.
const CLASSIC: [Color, Color, string][] = [
  ["navy", "beige", "Navy and beige"], ["navy", "khaki", "Navy and khaki"], ["navy", "white", "Navy and white"], ["navy", "grey", "Navy and grey"],
  ["white", "denim", "White and denim"], ["black", "white", "Black and white"], ["black", "denim", "Black and denim"], ["black", "grey", "Black and grey"],
  ["olive", "cream", "Olive and cream"], ["olive", "beige", "Olive and beige"], ["olive", "black", "Olive and black"], ["brown", "cream", "Brown and cream"],
  ["maroon", "beige", "Maroon and beige"], ["maroon", "denim", "Maroon and denim"], ["sky blue", "beige", "Sky blue and beige"], ["sky blue", "navy", "Sky blue and navy"],
  ["white", "beige", "White and beige"], ["grey", "denim", "Grey and denim"], ["mustard", "denim", "Mustard and denim"], ["pink", "grey", "Pink and grey"],
  ["teal", "beige", "Teal and beige"], ["lavender", "white", "Lavender and white"], ["green", "white", "Green and white"],
];

type Score = { score: number; reasons: { text: string; w: number }[]; occasion: Occasion | null; reject: boolean };

function colourScore(items: Garment[], out: Score) {
  const cols = items.filter((g) => g.category !== "accessory").map((g) => g.color);
  const multis = cols.filter((c) => c === "multi").length;
  const bold = [...new Set(cols.filter((c) => c !== "multi" && !neutral(c)))];
  for (const [a, b, name] of CLASSIC)
    if (cols.includes(a) && cols.includes(b)) {
      out.score += 1.5;
      out.reasons.push({ text: `${name}, a classic pair`, w: 1.5 });
      break;
    }
  if (multis > 1) out.score -= 3;
  else if (multis === 1 && bold.length) {
    out.score -= 2;
    return;
  } else if (multis === 1) {
    out.score += 0.5;
    out.reasons.push({ text: "The pattern stands out against plain neutrals", w: 0.5 });
  }
  if (bold.length === 0 && multis === 0) {
    out.score += 1;
    out.reasons.push({ text: "Clean neutrals that always work", w: 0.8 });
  } else if (bold.length === 1) {
    out.score += 2;
    out.reasons.push({ text: `One pop of ${bold[0]} against neutrals`, w: 1.2 });
  } else if (bold.length === 2) {
    const [a, b] = bold.map(hsl);
    const gap = a && b ? hueGap(a.h, b.h) : 90;
    if (gap < 40) {
      out.score += 1.2;
      out.reasons.push({ text: `${bold[0]} and ${bold[1]} sit side by side on the colour wheel`, w: 1 });
    } else if (gap > 150) {
      out.score += 0.6;
      out.reasons.push({ text: `${bold[0]} and ${bold[1]} are bold opposites`, w: 0.6 });
    } else out.score -= 2;
  } else if (bold.length >= 3) out.score -= 3;

  // Light against dark between the main top and bottom reads sharper than two similar shades.
  const top = items.find((g) => g.category === "top" || g.category === "layer");
  const bottom = items.find((g) => g.category === "bottom");
  if (top && bottom && top.color !== bottom.color) {
    const a = hsl(top.color), b = hsl(bottom.color);
    if (a && b && Math.abs(a.l - b.l) > 0.3) {
      out.score += 0.8;
      out.reasons.push({ text: "Light against dark keeps it sharp", w: 0.5 });
    }
  }
  if (top && bottom && top.color === bottom.color && !neutral(top.color)) {
    out.score += 0.8;
    out.reasons.push({ text: `Head-to-toe ${top.color}, a bold tonal look`, w: 0.7 });
  }
}

function scoreOutfit(items: Garment[], now: number): Score {
  const out: Score = { score: 0, reasons: [], occasion: null, reject: false };
  if (!items.length) return { ...out, reject: true };
  const core = items.filter((g) => g.category !== "shoes" && g.category !== "accessory");
  const kinds = items.map(kindOf);

  // Styles that don't belong together: never recommend these.
  for (let i = 0; i < kinds.length; i++) for (let j = i + 1; j < kinds.length; j++) if (clashes(kinds[i], kinds[j])) out.reject = true;

  // Every piece must suit a shared occasion.
  const shared = (["work", "party", "college", "casual"] as Occasion[]).filter((o) => core.every((g) => g.occasions.includes(o)));
  if (!shared.length) out.reject = true;

  // How dressy each piece is should roughly match.
  const f = items.filter((g) => g.category !== "accessory").map(formality);
  const gap = Math.max(...f) - Math.min(...f);
  if (gap > 2.5) out.reject = true;
  else if (gap <= 1) out.score += 1;
  else if (gap > 1.8) out.score -= 1.5;
  const level = f.reduce((a, b) => a + b, 0) / f.length;
  // The occasion that best fits how dressy the outfit is.
  const want: Occasion = level >= 3 ? "work" : level >= 2.3 ? "party" : level >= 1.3 ? "college" : "casual";
  out.occasion = shared.includes(want) ? want : shared[0] ?? null;
  if (level >= 2.5 && level < 3.3 && shared.includes("work")) out.reasons.push({ text: "Smart enough for work", w: 0.6 });

  colourScore(items, out);

  // Prints: one at a time.
  const loud = core.filter((g) => LOUD.test(g.title) || g.color === "multi").length;
  if (loud > 1) out.score -= 1.5;

  // Fit balance: a loose piece looks best against a cleaner one.
  const top = core.find((g) => g.category === "top");
  const bottom = core.find((g) => g.category === "bottom");
  if (top && bottom) {
    const loose = (x?: string) => ["Oversized", "Relaxed", "Baggy", "Wide-leg"].includes(x ?? "");
    const slim = (x?: string) => ["Slim", "Skinny", "Straight", "Fitted"].includes(x ?? "");
    if (loose(top.fit) && slim(bottom.fit)) {
      out.score += 1;
      out.reasons.push({ text: `A loose ${kindOf(top).toLowerCase() || "top"} balanced by slim ${kindOf(bottom).toLowerCase() || "bottoms"}`, w: 0.9 });
    } else if (top.fit === "Cropped" && ["Wide-leg", "Baggy", "Straight"].includes(bottom.fit ?? "")) {
      out.score += 1;
      out.reasons.push({ text: "A cropped top with wide legs, a flattering line", w: 0.9 });
    } else if (loose(top.fit) && loose(bottom.fit)) {
      out.score += 0.4;
      out.reasons.push({ text: "Relaxed streetwear proportions", w: 0.4 });
    }
  }
  if (top && bottom && kindOf(top) === "Kurta" && ["Jeans", "Palazzo", "Trousers"].includes(kindOf(bottom))) {
    out.score += 0.8;
    out.reasons.push({ text: "Kurta with straight bottoms, an easy Indo-western look", w: 0.7 });
  }

  // Rewear: pieces that haven't been out lately get a nudge, so the whole closet gets worn.
  const forgotten = core
    .map((g) => ({ g, days: g.lastWorn ? (now - g.lastWorn) / DAY : null }))
    .filter((x) => x.days === null || x.days > 21)
    .sort((a, b) => (b.days ?? 999) - (a.days ?? 999));
  out.score += Math.min(1.5, forgotten.length * 0.6);
  if (forgotten.length) {
    const x = forgotten[0];
    out.reasons.push({
      text: x.days === null ? `Your ${x.g.title.toLowerCase()} hasn't been worn yet` : `Your ${x.g.title.toLowerCase()} hasn't been worn in ${Math.round(x.days)} days`,
      w: 1.1,
    });
  }
  return out;
}

export type Recommendation = { garments: Garment[]; reason: string; occasion: Occasion | null; score: number };

const OCCASION_WORD: Record<Occasion, string> = { casual: "Casual", college: "College", work: "Work", party: "Going out" };

/**
 * The best few outfits from this closet: tops with bottoms, or dresses, each with a jacket when it
 * improves the look and shoes when they match. Each piece appears at most twice, so ideas stay varied.
 */
export function recommendLooks(closet: Garment[], person?: Pick<Person, "wears">, count = 6): Recommendation[] {
  const now = Date.now();
  // Never recommend a piece cut for a different body than the person says they wear.
  const fits = (g: Garment) => {
    const s = styleOf(g);
    return !s || !person?.wears || person.wears === "both" || s === person.wears;
  };
  const by = (c: Category) => closet.filter((g) => g.category === c && fits(g));
  const tops = by("top"), bottoms = by("bottom"), dresses = by("dress"), layers = by("layer"), shoes = by("shoes");
  const bases: Garment[][] = [...tops.flatMap((t) => bottoms.map((b) => [t, b])), ...dresses.map((d) => [d])];

  const scored = bases.flatMap((base) => {
    const first = scoreOutfit(base, now);
    if (first.reject) return [];
    let best = { items: base, s: first };
    // A jacket only if it makes the outfit better.
    for (const l of layers) {
      const items = [...base, l];
      const s = scoreOutfit(items, now);
      if (!s.reject && s.score > best.s.score + 0.4) best = { items, s };
    }
    // Shoes that match the outfit's dressiness and colours.
    let shoeBest: { items: Garment[]; s: Score } | null = null;
    for (const sh of shoes) {
      const items = [...best.items, sh];
      const s = scoreOutfit(items, now);
      if (!s.reject && s.score >= best.s.score - 0.2 && (!shoeBest || s.score > shoeBest.s.score)) shoeBest = { items, s };
    }
    if (shoeBest) best = shoeBest;
    return [best];
  });

  scored.sort((a, b) => b.s.score - a.s.score);
  const used = new Map<string, number>();
  const picked: Recommendation[] = [];
  for (const c of scored) {
    if (picked.length >= count) break;
    if (c.s.score < 1.5) break; // not good enough to recommend
    if (c.items.some((g) => (used.get(g.id) ?? 0) >= 2)) continue;
    c.items.forEach((g) => used.set(g.id, (used.get(g.id) ?? 0) + 1));
    const top2 = [...c.s.reasons].sort((a, b) => b.w - a.w).slice(0, 2).map((r) => r.text);
    const lead = c.s.occasion ? `${OCCASION_WORD[c.s.occasion]}. ` : "";
    picked.push({ garments: c.items, reason: lead + top2.join(". ") + (top2.length ? "." : ""), occasion: c.s.occasion, score: c.s.score });
  }
  return picked;
}

/** Is this a combination the stylist would advise against? Used to warn in the look builder. */
export function lookWarnings(items: Garment[]): string[] {
  const warnings: string[] = [];
  if (items.length < 2) return warnings;
  const kinds = items.map(kindOf);
  for (let i = 0; i < kinds.length; i++)
    for (let j = i + 1; j < kinds.length; j++) if (clashes(kinds[i], kinds[j])) warnings.push(`${items[i].title} and ${items[j].title} don't usually go together.`);
  const s = scoreOutfit(items, Date.now());
  const core = items.filter((g) => g.category !== "shoes" && g.category !== "accessory");
  if (core.length > 1 && !(["work", "party", "college", "casual"] as Occasion[]).some((o) => core.every((g) => g.occasions.includes(o)))) warnings.push("These pieces are meant for different occasions.");
  const f = items.filter((g) => g.category !== "accessory").map(formality);
  if (f.length > 1 && Math.max(...f) - Math.min(...f) > 2) warnings.push("One piece is much dressier than the rest.");
  if (s.score < 0 && !warnings.length) warnings.push("The colours may clash.");
  return warnings;
}

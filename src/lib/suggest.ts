import { NEUTRALS, type Garment, type Occasion, type Outfit } from "./types";

const DAY = 24 * 60 * 60 * 1000;

/** Items you haven't worn in a while score higher: the app nudges you to rewear what you own. */
function rewearScore(g: Garment, now: number) {
  const days = g.lastWorn ? (now - g.lastWorn) / DAY : 60;
  return Math.min(days, 60) / 60 + 1 / (1 + g.wearCount);
}

/** Two bold colours together are risky; neutral + anything works. */
function colorsWork(items: Garment[]) {
  const bold = items.filter((g) => !NEUTRALS.includes(g.color) && g.color !== "multi");
  const multi = items.filter((g) => g.color === "multi");
  if (multi.length > 1) return false;
  if (multi.length === 1 && bold.length > 0) return false;
  return new Set(bold.map((g) => g.color)).size <= 1;
}

function shuffle<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function suggestOutfits(
  closet: Garment[],
  occasion: Occasion,
  opts: { layer: boolean; count?: number } = { layer: false },
): Outfit[] {
  const now = Date.now();
  const fits = closet.filter((g) => g.occasions.includes(occasion));
  const by = (c: Garment["category"]) => fits.filter((g) => g.category === c);
  const tops = by("top");
  const bottoms = by("bottom");
  const dresses = by("dress");
  const layers = by("layer");

  const candidates: { garments: Garment[]; score: number }[] = [];

  for (const t of tops) for (const b of bottoms) candidates.push({ garments: [t, b], score: 0 });
  for (const d of dresses) candidates.push({ garments: [d], score: 0 });

  const withLayers = candidates.flatMap((c) => {
    if (!opts.layer || layers.length === 0) return [c];
    return layers.map((l) => ({ garments: [...c.garments, l], score: 0 }));
  });

  const scored = withLayers
    .filter((c) => colorsWork(c.garments))
    .map((c) => ({
      ...c,
      // a little randomness so "Shuffle" gives fresh ideas
      score:
        c.garments.reduce((s, g) => s + rewearScore(g, now), 0) / c.garments.length + Math.random() * 0.35,
    }))
    .sort((a, b) => b.score - a.score);

  // Avoid showing the same piece in every suggestion.
  const picked: typeof scored = [];
  const used = new Map<string, number>();
  for (const c of shuffle(scored.slice(0, 40)).sort((a, b) => b.score - a.score)) {
    if (c.garments.some((g) => (used.get(g.id) ?? 0) >= 1) && scored.length > (opts.count ?? 3) * 2) continue;
    picked.push(c);
    c.garments.forEach((g) => used.set(g.id, (used.get(g.id) ?? 0) + 1));
    if (picked.length >= (opts.count ?? 3)) break;
  }

  return picked.map((c) => ({ garments: c.garments, reason: explain(c.garments, now) }));
}

function explain(items: Garment[], now: number) {
  const forgotten = items.filter((g) => !g.lastWorn || now - g.lastWorn > 21 * DAY);
  if (forgotten.length) {
    const g = forgotten[0];
    return g.lastWorn
      ? `Your ${g.title.toLowerCase()} hasn't been worn in ${Math.round((now - g.lastWorn) / DAY)} days.`
      : `You haven't worn your ${g.title.toLowerCase()} yet. Give it a spin!`;
  }
  return "A fresh combo from pieces you already own.";
}

/** Order for layered try-on: inner pieces first, jacket last. */
export function layerOrder(items: Garment[]) {
  const rank = { bottom: 0, dress: 0, top: 1, layer: 2 } as const;
  return [...items].sort((a, b) => rank[a.category] - rank[b.category]);
}

import type { Garment, Person, PersonPhoto } from "./types";

export type Pick = { photo: PersonPhoto; index: number; reason: string };

/**
 * Choose which of a profile's photos to use for these clothes.
 * Trousers, skirts and dresses need the legs in view, so full-length photos win;
 * otherwise the photo with the best checks (and the most detail) wins.
 */
export function pickPhoto(person: Person, garments: Garment[]): Pick | null {
  const photos = person.photos;
  if (!photos.length) return null;
  const needsLegs = garments.some((g) => g.category === "bottom" || g.category === "dress" || g.category === "shoes");
  const scored = photos.map((photo, index) => ({ photo, index, score: photo.meta?.score ?? 0, full: !!photo.meta?.full }));
  const pool = needsLegs && scored.some((s) => s.full) ? scored.filter((s) => s.full) : scored;
  const best = pool.reduce((a, b) => (b.score > a.score ? b : a));
  const reason =
    photos.length === 1
      ? "Your only photo"
      : needsLegs && best.full
        ? "Full length, best for this outfit"
        : best.photo.meta
          ? "Your clearest photo"
          : "Your first photo";
  return { photo: best.photo, index: best.index, reason };
}

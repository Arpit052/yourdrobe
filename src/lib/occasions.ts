import { NEUTRALS, type Color, type Occasion } from "./types";

// What each type of garment is usually worn for. Ordered as shown: casual, college, work, party.
const BY_KIND: Record<string, Occasion[]> = {
  "T-shirt": ["casual", "college"],
  Shirt: ["college", "work", "party"],
  Polo: ["casual", "college", "work"],
  Sweater: ["casual", "college", "work"],
  Sweatshirt: ["casual", "college"],
  Hoodie: ["casual", "college"],
  Kurta: ["college", "work", "party"],
  "Crop top": ["casual", "party"],
  "Tank top": ["casual"],
  Blouse: ["work", "party"],
  Top: ["casual", "college"],
  Jeans: ["casual", "college", "party"],
  Trousers: ["work", "party"],
  Chinos: ["college", "work"],
  "Cargo pants": ["casual", "college"],
  Joggers: ["casual"],
  Shorts: ["casual"],
  Skirt: ["casual", "college", "party"],
  Leggings: ["casual"],
  Palazzo: ["casual", "work"],
  Dress: ["casual", "party"],
  "Maxi dress": ["casual", "party"],
  Jumpsuit: ["casual", "party"],
  "Co-ord set": ["casual", "party"],
  Saree: ["work", "party"],
  Lehenga: ["party"],
  Gown: ["party"],
  Anarkali: ["party"],
  Jacket: ["casual", "college"],
  "Denim jacket": ["casual", "college"],
  "Leather jacket": ["casual", "party"],
  Blazer: ["work", "party"],
  Coat: ["work", "party"],
  Bomber: ["casual", "college"],
  Cardigan: ["casual", "college", "work"],
  Shrug: ["casual", "party"],
  Overshirt: ["casual", "college"],
  Sneakers: ["casual", "college"],
  Shoes: ["work", "party"],
  Loafers: ["college", "work", "party"],
  Boots: ["casual", "college", "party"],
  Sandals: ["casual"],
  Heels: ["work", "party"],
  Flats: ["casual", "college", "work"],
  Slides: ["casual"],
  Cap: ["casual", "college"],
  Hat: ["casual", "party"],
  Beanie: ["casual", "college"],
  Sunglasses: ["casual", "party"],
  Watch: ["casual", "college", "work", "party"],
  Bag: ["casual", "college", "work", "party"],
  Scarf: ["casual", "college", "work"],
  Belt: ["college", "work", "party"],
};
const BY_CATEGORY: Record<string, Occasion[]> = { top: ["casual", "college"], bottom: ["casual", "college"], dress: ["casual", "party"], layer: ["casual", "college"], shoes: ["casual", "college"], accessory: ["casual", "college", "work", "party"] };

const DRESSY = /\b(satin|silk|velvet|sequin|sequins|lace|embellished|embroidered|glitter|metallic|zari|festive|evening|cocktail)\b/i;
const FORMAL = /\b(formal|oxford|linen|tailored|pleated|office|suit)\b/i;
const LOUD = /\b(graphic|print(ed)?|logo|slogan|cartoon|band|jersey|varsity|distressed|ripped|tie[- ]?dye|camo)\b|\d{2}/i;
const SPORTY = /\b(gym|sport|sports|track|running|athletic|training)\b/i;

/**
 * Suggest occasions from the type, colour, fit and name, the way a stylist would:
 * graphic tees aren't for work, satin and sequins are for parties, plain neutrals stretch further.
 */
export function suggestOccasions(input: { kind?: string; category: string; color: Color; fit?: string; title: string }): Occasion[] {
  const set = new Set<Occasion>(BY_KIND[input.kind ?? ""] ?? BY_CATEGORY[input.category] ?? ["casual"]);
  const t = input.title;
  if (DRESSY.test(t)) {
    set.add("party");
    set.delete("college");
  }
  if (FORMAL.test(t)) set.add("work");
  if (LOUD.test(t) || input.fit === "Oversized" || input.fit === "Baggy" || input.fit === "Cropped") set.delete("work");
  if (SPORTY.test(t)) {
    set.clear();
    set.add("casual");
  }
  // Plain neutral shirts, trousers and knits stretch to work; a bold shirt or black piece suits a night out.
  const neutral = NEUTRALS.includes(input.color);
  if (neutral && ["Shirt", "Trousers", "Chinos", "Sweater", "Cardigan", "Polo"].includes(input.kind ?? "") && !LOUD.test(t) && !SPORTY.test(t)) set.add("work");
  if ((input.color === "black" || input.color === "maroon") && input.category !== "bottom" && !SPORTY.test(t)) set.add("party");
  if (!set.size) set.add("casual");
  return (["casual", "college", "work", "party"] as Occasion[]).filter((o) => set.has(o));
}

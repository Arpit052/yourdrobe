import type { Garment, Person } from "./types";

// Words in a garment's name or photo file name that say how it's cut.
const WOMENS = /\b(women'?s?|woman|womens|ladies|lady|girls?|female|feminine|maternity|bralette|bra|bodycon|blouse|kurti|saree|sari|lehenga|skirt|gown|camisole|cami|corset|halter|strapless|off[- _]?(the[- _]?)?shoulder|one[- _]?shoulder)\b/i;
const MENS = /\b(men'?s?|mens|man|boys?|male|gents)\b/i;
const WOMENS_KINDS = ["Crop top", "Blouse", "Skirt", "Leggings", "Palazzo", "Dress", "Maxi dress", "Saree", "Lehenga", "Gown", "Anarkali", "Shrug", "Heels"];

/** Which way a piece seems cut, from its name, its type and its photo's file name. */
export function styleOf(g: Garment): "menswear" | "womenswear" | null {
  const text = `${g.title} ${(g.source ?? "").replace(/[_.-]+/g, " ")}`;
  if (WOMENS.test(text) || (g.kind && WOMENS_KINDS.includes(g.kind)) ) return "womenswear";
  if (MENS.test(text)) return "menswear";
  return null;
}

/** A gentle note when a piece is cut for a different body than this person usually wears. */
export function styleNote(person: Person, g: Garment): string | null {
  const s = styleOf(g);
  if (!s || person.wears === "both" || s === person.wears) return null;
  // Not told how this person dresses: say who it's usually made for, once, without assuming.
  if (!person.wears)
    return `${g.title} is usually made for ${s === "womenswear" ? "women" : "men"}. If that isn't how ${person.name} dresses, the try-on may keep its cut. Set "Usually wears" in ${person.name}'s profile to be warned only when it matters.`;
  return s === "womenswear"
    ? `${g.title} is made for women (womenswear), and ${person.name} usually wears menswear. The try-on may keep its cut, like a fitted waist, bare shoulders or straps. Try it if you like, or pick How to wear it to adjust.`
    : `${g.title} is made for men (menswear), and ${person.name} usually wears womenswear. It may sit boxier and longer.`;
}

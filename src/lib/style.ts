import type { Garment, Person } from "./types";

// Words in a garment's name or photo file name that say how it's cut.
const WOMENS = /\b(women'?s?|woman|womens|ladies|lady|girls?|female|feminine|maternity|bralette|bra|bodycon|blouse|kurti|saree|sari|lehenga|skirt|gown|camisole|cami|corset|halter|strapless|off[- _]?(the[- _]?)?shoulder|one[- _]?shoulder)\b/i;
const MENS = /\b(men'?s?|mens|man|boys?|male|gents)\b/i;
const WOMENS_KINDS = ["Crop top", "Blouse", "Skirt", "Leggings", "Palazzo", "Saree", "Lehenga", "Gown", "Anarkali", "Shrug"];

/** Which way a piece seems cut, from its name, its type and its photo's file name. */
export function styleOf(g: Garment): "menswear" | "womenswear" | null {
  const text = `${g.title} ${(g.source ?? "").replace(/[_.-]+/g, " ")}`;
  if (WOMENS.test(text) || (g.kind && WOMENS_KINDS.includes(g.kind)) || g.category === "dress") return "womenswear";
  if (MENS.test(text)) return "menswear";
  return null;
}

/** A gentle note when a piece is cut for a different body than this person usually wears. */
export function styleNote(person: Person, g: Garment): string | null {
  const s = styleOf(g);
  if (!s || !person.wears || person.wears === "both" || s === person.wears) return null;
  return s === "womenswear"
    ? `${g.title} looks like womenswear. On ${person.name} the try-on may keep its cut, like a fitted waist, bare shoulders or straps. Try it if you like, or pick How to wear it to adjust.`
    : `${g.title} looks like menswear, so it may sit boxier and longer on ${person.name}.`;
}

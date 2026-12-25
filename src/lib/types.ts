export type Category = "top" | "bottom" | "dress" | "layer" | "shoes" | "accessory";
export type Occasion = "casual" | "college" | "work" | "party";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" },
  { id: "dress", label: "Dress / One-piece" },
  { id: "layer", label: "Jacket / Layer" },
  { id: "shoes", label: "Shoes" },
  { id: "accessory", label: "Accessory" },
];

/** Specific garment types. The category decides layering (bottom → top → jacket); the kind gives Clothsy a precise title. */
export const KINDS: Record<Category, string[]> = {
  top: ["T-shirt", "Shirt", "Polo", "Sweater", "Sweatshirt", "Hoodie", "Kurta", "Crop top", "Tank top", "Blouse", "Top"],
  bottom: ["Jeans", "Trousers", "Chinos", "Cargo pants", "Joggers", "Shorts", "Skirt", "Leggings", "Palazzo"],
  dress: ["Dress", "Maxi dress", "Jumpsuit", "Co-ord set", "Saree", "Lehenga", "Gown", "Anarkali"],
  layer: ["Jacket", "Denim jacket", "Leather jacket", "Blazer", "Coat", "Bomber", "Cardigan", "Shrug", "Overshirt"],
  shoes: ["Sneakers", "Shoes", "Loafers", "Boots", "Sandals", "Heels", "Flats", "Slides"],
  accessory: ["Cap", "Hat", "Beanie", "Sunglasses", "Watch", "Bag", "Scarf", "Belt"],
};
const KIND_WORDS: Record<string, string> = {
  tee: "T-shirt", tshirt: "T-shirt", "t shirt": "T-shirt", pants: "Trousers", pant: "Trousers", jumper: "Sweater", pullover: "Sweatshirt",
  kurti: "Kurta", sari: "Saree", trackpants: "Joggers", tracks: "Joggers", cargos: "Cargo pants", cargo: "Cargo pants", tank: "Tank top",
  overcoat: "Coat", trench: "Coat", denim: "Jeans", jeans: "Jeans", jacket: "Jacket",
  sneaker: "Sneakers", trainers: "Sneakers", kicks: "Sneakers", oxfords: "Shoes", derby: "Shoes", brogues: "Shoes", chelsea: "Boots",
  slippers: "Slides", flipflops: "Slides", baseball: "Cap", bucket: "Hat", fedora: "Hat", shades: "Sunglasses", glasses: "Sunglasses",
  backpack: "Bag", tote: "Bag", handbag: "Bag", purse: "Bag", stole: "Scarf", muffler: "Scarf",
};

/** Guess the type from a name like "Green striped sweater" → Sweater. Longest match wins. */
export function guessKind(title: string): string | null {
  const t = ` ${title.toLowerCase().replace(/[^a-z\s-]/g, " ")} `;
  const all = (Object.values(KINDS).flat() as string[]).sort((a, b) => b.length - a.length);
  const hit = all.find((k) => t.includes(` ${k.toLowerCase()} `) || t.includes(` ${k.toLowerCase()}s `));
  if (hit) return hit;
  const word = Object.keys(KIND_WORDS).sort((a, b) => b.length - a.length).find((w) => t.includes(` ${w} `) || t.includes(` ${w}s `));
  return word ? KIND_WORDS[word] : null;
}

export const kindCategory = (kind: string): Category =>
  (Object.keys(KINDS) as Category[]).find((c) => KINDS[c].includes(kind)) ?? "top";

export const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: "casual", label: "Casual" },
  { id: "college", label: "College" },
  { id: "work", label: "Work" },
  { id: "party", label: "Party" },
];

export const COLORS = [
  "black", "white", "cream", "grey", "beige", "khaki", "brown", "tan", "navy", "blue", "denim", "sky blue",
  "teal", "green", "olive", "mint", "red", "maroon", "pink", "peach", "yellow", "mustard", "orange", "purple", "lavender", "multi",
] as const;
export type Color = (typeof COLORS)[number];

/** The colour a name mentions ("Sky blue linen shirt" → "sky blue"), if any. */
export function colorInName(name: string): Color | null {
  const low = name.toLowerCase().replace(/\bgray\b/g, "grey");
  const found = COLORS.filter((c) => c !== "multi" && c !== "denim" && new RegExp(`\\b${c}\\b`).test(low));
  return found.sort((a, b) => b.length - a.length)[0] ?? null;
}

export const NEUTRALS: Color[] = ["black", "white", "cream", "grey", "beige", "khaki", "tan", "navy", "denim", "brown"];

/** Swatch colours for the picker and for matching a photo's main colour. */
export const COLOR_HEX: Record<Color, string> = {
  black: "#1b1b1d", white: "#f5f5f2", cream: "#efe6d2", grey: "#8d8f93", beige: "#d8c4a0", khaki: "#b9a76f", brown: "#6b4a33",
  tan: "#b88a5c", navy: "#1f2b4a", blue: "#3466c2", denim: "#4a6a96", "sky blue": "#8ec3ea", teal: "#1f7f80", green: "#2f8a4b",
  olive: "#6f7541", mint: "#a8dcc3", red: "#c8312f", maroon: "#6e1f2b", pink: "#e98bb0", peach: "#f3b597", yellow: "#efd34a",
  mustard: "#c99a2e", orange: "#e8772e", purple: "#6c3f9e", lavender: "#b9a6e0", multi: "conic-gradient(#e85,#ec4,#5c8,#58e,#b6e,#e85)",
};

export interface Garment {
  id: string;
  title: string;
  category: Category;
  /** Specific type, e.g. "Jeans" or "Kurta". Older items may not have one. */
  kind?: string;
  /** How it fits, e.g. "Oversized". Sent in the title so the try-on drapes it right. */
  fit?: string;
  /** How it's worn, e.g. "Both shoulders" or "Tucked in". Unset means as in the photo. */
  wear?: string;
  /** The photo's file name when it was added, e.g. "Womens_Mid_Rise_Wide_Leg_Jeans.jpg": a hint of how the piece is cut. */
  source?: string;
  color: Color;
  occasions: Occasion[];
  image: string; // compressed data URL
  wearCount: number;
  lastWorn: number | null;
  addedAt: number;
}

export interface Look {
  id: string;
  name: string;
  garmentIds: string[];
  image: string; // final try-on render (data URL)
  /** The photo the try-on started from, for before-and-after views. */
  before?: string;
  demo: boolean;
  createdAt: number;
}

export interface Profile {
  photo: string | null;
  consent: boolean;
}

export interface Outfit {
  garments: Garment[];
  reason: string;
}

/* ---------------- Profiles ("Who's trying on?") ---------------- */

export interface PhotoMeta {
  /** Head to ankles visible, so it suits trousers, skirts and dresses. */
  full: boolean;
  /** Higher is a better try-on photo (passed checks, size of the body in frame). */
  score: number;
  /** Square head-and-shoulders crop, used as the profile picture. */
  avatar: string | null;
  /** Size in pixels of the face crop in the original photo: bigger means a sharper profile picture. 0 if no face was found. */
  face?: number;
  checks: { id: string; ok: boolean | null; label: string; tip: string }[];
}

export interface PersonPhoto {
  id: string;
  src: string;
  meta: PhotoMeta | null;
  addedAt: number;
}

export interface Person {
  id: string;
  name: string;
  /** Accent hue (0–360) for this profile's glow. */
  hue: number;
  photos: PersonPhoto[];
  /** The photo chosen for the profile picture. When unset, the clearest face is picked automatically. */
  coverId?: string;
  /** What this person usually wears, so the app can warn when a piece is cut for a different body. Optional. */
  wears?: "menswear" | "womenswear" | "both";
  consent: boolean;
  createdAt: number;
}

export const MAX_PHOTOS = 3;
export const HUES = [24, 340, 265, 200, 150];

/** Fits that change how a garment should drape on the body. */
export const FITS: Record<Category, string[]> = {
  shoes: [],
  accessory: [],
  top: ["Regular", "Oversized", "Slim", "Relaxed", "Cropped", "Longline"],
  bottom: ["Regular", "Slim", "Skinny", "Straight", "Relaxed", "Wide-leg", "Baggy"],
  dress: ["Regular", "Fitted", "Flowy", "A-line", "Bodycon"],
  layer: ["Regular", "Oversized", "Slim", "Cropped", "Longline"],
};

/** Ways a piece can be worn, and the words the try-on gets for each. "As in the photo" adds nothing. */
export const WEARS: Record<Category, { label: string; words: string }[]> = {
  top: [
    { label: "As in the photo", words: "" },
    { label: "Both shoulders", words: "worn normally with a regular neckline covering both shoulders" },
    { label: "Off one shoulder", words: "worn off one shoulder" },
    { label: "Tucked in", words: "tucked in" },
  ],
  // Length is what goes wrong most with trousers and jeans, so say how long they should be.
  bottom: [
    { label: "As in the photo", words: "" },
    { label: "Full length", words: "full length, reaching down to the shoes" },
    { label: "Ankle length", words: "ankle length" },
    { label: "Rolled up", words: "with the hems rolled up at the ankle" },
  ],
  dress: [
    { label: "As in the photo", words: "" },
    { label: "Both shoulders", words: "worn normally covering both shoulders" },
    { label: "Off one shoulder", words: "worn off one shoulder" },
  ],
  layer: [
    { label: "As in the photo", words: "" },
    { label: "Open", words: "worn open" },
    { label: "Buttoned up", words: "buttoned up" },
  ],
  shoes: [],
  accessory: [],
};

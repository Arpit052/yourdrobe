"use client";
import type { Garment, Person, PersonPhoto } from "./types";
import { styleNote } from "./style";
import { checkGarmentPhoto } from "./quality";

const garmentChecks = new Map<string, Promise<{ id: string; ok: boolean | null; tip: string }[]>>();

/**
 * Reasons this try-on is likely to come out weak, found before any credit is spent.
 * Empty when everything looks fine.
 */
export async function preflight(person: Person, photo: PersonPhoto, garments: Garment[]): Promise<string[]> {
  const issues: string[] = [];
  const meta = photo.meta;
  if (meta) {
    for (const c of meta.checks) if (c.ok === false && c.id !== "res") issues.push(`Your photo: ${c.tip}`);
    const needsLegs = garments.some((g) => g.category === "bottom" || g.category === "dress" || g.category === "shoes");
    const bodyChecked = !meta.checks.some((c) => c.id === "pose");
    if (needsLegs && bodyChecked && !meta.full) issues.push("Your photo doesn't show you head to feet, so trousers, skirts and dresses come out shorter or cut off. Add a full-length photo.");
  }
  for (const g of garments) {
    const key = `${g.id}:${g.image.length}`;
    if (!garmentChecks.has(key)) garmentChecks.set(key, checkGarmentPhoto(g.image).catch(() => []));
    const checks = await garmentChecks.get(key)!;
    for (const c of checks) {
      if (c.ok !== false) continue;
      // A one-shoulder cut is only a problem if it isn't meant to be worn that way.
      if (c.id === "asym" && g.wear && g.wear !== "Off one shoulder") continue;
      if (c.id === "asym" && g.wear === "Off one shoulder") continue;
      if (c.id === "asym" && !["top", "dress", "layer"].includes(g.category)) continue;
      if (["single", "alone", "plain", "asym"].includes(c.id)) issues.push(`${g.title}: ${c.tip}`);
    }
    // Once they've said how to wear it, don't ask again.
    const note = g.wear ? null : styleNote(person, g);
    if (note) issues.push(note);
  }
  return issues;
}

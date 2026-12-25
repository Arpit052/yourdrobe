"use client";
import { get, set, del, keys, delMany } from "idb-keyval";
import type { Garment, Look, Person } from "./types";

// Everything lives in the browser's IndexedDB: no account, no server database.
const K = {
  profiles: "yd:profiles",
  closet: (pid: string) => `yd:p:${pid}:closet`,
  custom: (pid: string) => `yd:p:${pid}:custom`,
  looks: (pid: string) => `yd:p:${pid}:looks`,
  cache: (pid: string, key: string) => `yd:tryon:${pid}:${key}`,
  // single-user data from earlier versions
  legacyCloset: "yd:closet",
  legacyLooks: "yd:looks",
  legacyProfile: "yd:profile",
};

/** The profile used most recently in this browser, for the welcome screen. */
export const loadLastProfile = async () => (await get("yd:last")) as string | undefined;
export const saveLastProfile = (pid: string) => set("yd:last", pid);

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const loadProfiles = async () => ((await get(K.profiles)) as Person[] | undefined) ?? [];
export const saveProfiles = (p: Person[]) => set(K.profiles, p);

export const loadCloset = async (pid: string) => ((await get(K.closet(pid))) as Garment[] | undefined) ?? [];
export const saveCloset = (pid: string, items: Garment[]) => set(K.closet(pid), items);

export const loadLooks = async (pid: string) => ((await get(K.looks(pid))) as Look[] | undefined) ?? [];
export const saveLooks = (pid: string, looks: Look[]) => set(K.looks(pid), looks);

/** Outfits put together by hand, as lists of garment ids. */
export const loadCustom = async (pid: string) => ((await get(K.custom(pid))) as string[][] | undefined) ?? [];
export const saveCustom = (pid: string, sets: string[][]) => set(K.custom(pid), sets);

// Try-on cache, per profile: the same photo + garments never spends a second credit.
export const getCached = async (pid: string, key: string) => (await get(K.cache(pid, key))) as string | undefined;
export const setCached = (pid: string, key: string, image: string) => set(K.cache(pid, key), image);

async function deleteWhere(test: (k: string) => boolean) {
  const all = (await keys()) as unknown[];
  await delMany(all.filter((k): k is string => typeof k === "string" && test(k)));
}

/** Remove a profile's cached try-ons (they contain that person's photo). */
export const clearTryOnCache = (pid: string) => deleteWhere((k) => k.startsWith(`yd:tryon:${pid}:`));

/** Remove a profile and everything that belongs to it. */
export async function deleteProfileData(pid: string) {
  await Promise.all([del(K.closet(pid)), del(K.looks(pid)), del(K.custom(pid)), clearTryOnCache(pid)]);
}

/** Wipe everything yourdrobe stored in this browser. */
export const clearEverything = () => deleteWhere((k) => k.startsWith("yd:"));

/** Earlier versions kept one person's data; turn it into the first profile. */
export async function migrateLegacy(): Promise<Person[] | null> {
  const [old, closet, looks] = await Promise.all([
    get(K.legacyProfile) as Promise<{ photo: string | null; consent: boolean } | undefined>,
    get(K.legacyCloset) as Promise<Garment[] | undefined>,
    get(K.legacyLooks) as Promise<Look[] | undefined>,
  ]);
  if (!old && !closet?.length) return null;
  const id = uid();
  const person: Person = {
    id,
    name: "Me",
    hue: 24,
    photos: old?.photo ? [{ id: uid(), src: old.photo, meta: null, addedAt: Date.now() }] : [],
    consent: !!old?.consent,
    createdAt: Date.now(),
  };
  await Promise.all([
    saveProfiles([person]),
    saveCloset(id, closet ?? []),
    saveLooks(id, looks ?? []),
    del(K.legacyProfile),
    del(K.legacyCloset),
    del(K.legacyLooks),
    deleteWhere((k) => /^yd:tryon:[0-9a-f]{32}$/.test(k)),
  ]);
  return [person];
}

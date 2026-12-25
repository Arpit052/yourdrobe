"use client";
import { WEARS, colorInName, guessKind, type Garment } from "./types";
import { getCached, setCached } from "./store";
import { fingerprint } from "./image";
import { frameGarment } from "./framing";
import { layerOrder } from "./suggest";
import { restoreOriginal } from "./restore";
import { labelAsAi } from "./ailabel";

/**
 * `image` can be Clothsy's own link to the result, shown straight away and at full quality;
 * `settled` resolves to the app's saved copy (a data URL) a moment later.
 */
export type TryOnResult = { image: string; settled: Promise<string>; demo: boolean; creditsUsed: number; clothsyMs: number };
type ApiResult = {
  image?: string;
  demo: boolean;
  timing?: { upload: number; clothsy: number; finish: number };
  personId?: string;
  garmentId?: string;
  /** Clothsy's own link to the result, signed by our server, so the next layer can use it without uploading. */
  resultUrl?: string;
  resultSig?: string;
};

/** Clothsy gets better results from a descriptive title, so make sure the colour is in it. */
// Words that already name a type, so "Plain tee" isn't sent as "plain tee t-shirt".
const SAME: Record<string, string[]> = {
  "t-shirt": ["tee", "tshirt", "t shirt"],
  jeans: ["denim"],
  trousers: ["pants", "pant"],
  sweatshirt: ["pullover"],
  "denim jacket": ["denim jacket", "jean jacket"],
};

export function garmentTitle(g: Garment) {
  let t = g.title.trim();
  const low = () => t.toLowerCase();
  // Add the type if the name doesn't say it ("baggy" → "baggy jeans").
  // If the name already names a type ("Sweater"), trust the name over the picked type.
  const kind = guessKind(t) ? undefined : g.kind?.toLowerCase();
  const named = kind && (low().includes(kind) || (SAME[kind] ?? []).some((w) => low().includes(w)) || kind.split(/[\s-]/).every((w) => low().includes(w)));
  if (kind && !named) t = `${t} ${kind}`;
  // Add the fit ("oversized", "wide-leg") if the name doesn't say it: it changes how the garment drapes.
  if (g.fit && !low().includes(g.fit.toLowerCase())) t = `${g.fit.toLowerCase()} ${t[0].toLowerCase()}${t.slice(1)}`;
  // Add the colour if the name doesn't say it.
  if (g.color !== "multi" && !low().includes(g.color) && !colorInName(g.title)) t = `${g.color} ${t[0].toLowerCase()}${t.slice(1)}`;
  // How it's worn goes last ("…, worn off one shoulder"), when it isn't simply as in the photo.
  const wear = g.wear && WEARS[g.category].find((w) => w.label === g.wear)?.words;
  // Clothsy reads up to 120 characters: shorten a long name, never the part about how it's worn.
  if (wear) t = `${t.slice(0, 118 - wear.length).trim()}, ${wear}`;
  return t[0].toUpperCase() + t.slice(1, 120);
}

/**
 * The API takes JPEG or PNG under 4 MB, and a hosted server accepts about 4.5 MB per request in total.
 * Results from an earlier step can come back as WebP or a large PNG, so every image is re-encoded as a
 * high-quality JPEG (max 1600 px). If it is still too big, quality is lowered a little at a time,
 * keeping the full resolution, until it fits its share of the request.
 */
async function toJpeg(dataUrl: string, max = 1600, budget = 2_400_000): Promise<string> {
  const isJpeg = dataUrl.startsWith("data:image/jpeg");
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = () => rej(new Error("Couldn't read an image for the try-on."));
    el.src = dataUrl;
  });
  if (isJpeg && Math.max(img.width, img.height) <= max && dataUrl.length < budget) return dataUrl;
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL("image/jpeg", 0.92);
  for (const q of [0.88, 0.84, 0.8, 0.75, 0.7]) {
    if (out.length < budget) break;
    out = c.toDataURL("image/jpeg", q);
  }
  return out;
}

/** Thrown when the site has an access code and this browser doesn't have the right one. */
export class LockedError extends Error {}

const PASS_KEY = "yd:pass";
export const getPasscode = () => {
  try {
    return localStorage.getItem(PASS_KEY) ?? "";
  } catch {
    return "";
  }
};
export const setPasscode = (code: string) => {
  try {
    localStorage.setItem(PASS_KEY, code);
  } catch {
    /* private mode: the code is asked again next time */
  }
};

/** A clear message that says which photo Clothsy couldn't use, and what to change. */
function explain(data: { code?: string; which?: string | null }, garment: Garment) {
  const rejected = data.code === "PERSON_PHOTO_REJECTED" || data.code === "GARMENT_REJECTED" || data.code === "IMAGE_REJECTED";
  if (!rejected) return "";
  if (data.which === "person")
    return "Clothsy couldn't use your photo. Use a clear, well-lit photo of just you, facing the camera, with no one else in it.";
  if (data.which === "garment" || data.code === "GARMENT_REJECTED")
    return `Clothsy couldn't use the photo of "${garment.title}". Use a photo of just this one piece, laid flat or on a hanger, on a plain background.`;
  return `Clothsy couldn't use one of the photos. Check that "${garment.title}" is the only item in its photo, and that your photo shows just you, clearly.`;
}

/* ---------- Upload ids: a photo uploaded once can be reused for 24 hours, so it isn't sent again ---------- */
const IDS_KEY = "yd:uploads";
type Ids = Record<string, { id: string; exp: number }>;
const readIds = (): Ids => {
  try {
    return JSON.parse(localStorage.getItem(IDS_KEY) || "{}");
  } catch {
    return {};
  }
};
const writeIds = (ids: Ids) => {
  try {
    const now = Date.now();
    localStorage.setItem(IDS_KEY, JSON.stringify(Object.fromEntries(Object.entries(ids).filter(([, v]) => v.exp > now))));
  } catch {
    /* storage full or private mode: photos are simply sent again */
  }
};
const idKey = (photo: string) => fingerprint(photo.slice(-4096), String(photo.length));
// Treat an id as usable until 30 minutes before it expires.
const SAFE = 30 * 60 * 1000;
async function knownId(jpeg: string) {
  const hit = readIds()[await idKey(jpeg)];
  return hit && hit.exp - SAFE > Date.now() ? hit.id : undefined;
}
async function rememberId(jpeg: string, id: string, exp = Date.now() + 24 * 3600 * 1000) {
  const ids = readIds();
  ids[await idKey(jpeg)] = { id, exp };
  writeIds(ids);
}
const forgetIds = () => writeIds({});

// Garments are sent at full size too: small details like logos and prints come out sharper.
const GARMENT = [1600, 1_700_000] as const;
/** Crop the garment to fill the frame, then fit the API's limits. */
async function prepGarment(src: string) {
  const framed = await frameGarment(src).catch(() => src);
  return toJpeg(framed, ...GARMENT);
}

const warming = new Map<string, Promise<void>>();
/**
 * Upload a photo in the background while the user is still choosing (free, the id lasts 24 hours),
 * so pressing "Try on" only has to wait for the try-on itself.
 */
export function warmPhoto(photo: string, kind: "person" | "garment" = "person") {
  if (warming.has(photo)) return warming.get(photo)!;
  const job = (async () => {
    if (await knownId(photo)) return;
    const jpeg = kind === "garment" ? await prepGarment(photo) : await toJpeg(photo);
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-yourdrobe-pass": getPasscode() },
      body: JSON.stringify({ image: jpeg }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) await rememberId(photo, data.id, data.expiresAt ? Date.parse(data.expiresAt) : undefined);
  })().catch(() => {
    warming.delete(photo); // try again next time
  });
  warming.set(photo, job);
  return job;
}

export const warmGarment = (g: Garment) => warmPhoto(g.image, "garment");

const HOST_KEY = "yd:resulthost";
/** Open the connections a try-on will need, so none of them has to be set up while the user is waiting. */
export function wakeUp() {
  fetch("/api/tryon", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-yourdrobe-pass": getPasscode() },
    body: JSON.stringify({ ping: true }),
  }).catch(() => {});
  try {
    const host = localStorage.getItem(HOST_KEY); // where the last result was loaded from
    if (host && !document.querySelector(`link[rel=preconnect][href="${host}"]`)) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = host;
      document.head.append(link);
    }
  } catch {
    /* private mode */
  }
}

/* ---------- One id per try-on, kept until it's finished ---------- */
// Clothsy never charges twice for the same id. If the page is reloaded, the connection drops or the
// person presses Stop, pressing Try on again picks up the try-on that was already paid for.
const ATTEMPTS_KEY = "yd:attempts";
type Attempts = Record<string, { id: string; at: number; tries: number }>;
const readAttempts = (): Attempts => {
  try {
    return JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "{}");
  } catch {
    return {};
  }
};
const writeAttempts = (a: Attempts) => {
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(a));
  } catch {
    /* private mode */
  }
};
export function attemptId(key: string) {
  const all = Object.fromEntries(Object.entries(readAttempts()).filter(([, v]) => Date.now() - v.at < 3600_000));
  const old = all[key];
  const next = old && old.tries < 3 ? { ...old, tries: old.tries + 1 } : { id: crypto.randomUUID(), at: Date.now(), tries: 1 };
  writeAttempts({ ...all, [key]: next });
  return next.id;
}
export function endAttempt(key: string) {
  const all = readAttempts();
  delete all[key];
  writeAttempts(all);
}
// After these, the try-on may still be running or can be asked for again with the same id.
const STILL_OPEN = ["INTERNAL_ERROR", "START_FAILED", "UNAVAILABLE", "CONNECTION_ERROR", "TRYON_TIMEOUT", "RATE_LIMITED"];

/** `prev` is the previous layer's result link: Clothsy can read it directly, so it isn't uploaded again. */
async function callApi(personIn: string | Promise<string>, garment: Garment, attempt: string, retry = true, prev?: { url: string; sig: string }, signal?: AbortSignal): Promise<ApiResult> {
  // With the previous layer's link, the person photo itself isn't needed (it may still be on its way).
  const person = prev ? "" : await personIn;
  // Background uploads of these photos may be just finishing.
  await Promise.all([person && warming.get(person), warming.get(garment.image)]);
  // Ids are remembered by the original photo, so the same photo always finds its upload.
  const [personId, garmentId] = await Promise.all([person ? knownId(person) : undefined, knownId(garment.image)]);
  // Only prepare photos that still have to be sent: usually both were uploaded while the user was choosing.
  const [p, g] = await Promise.all([person && !personId ? toJpeg(person) : "", garmentId ? "" : prepGarment(garment.image)]);
  let res: Response;
  try {
    res = await fetch("/api/tryon", {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json", "x-yourdrobe-pass": getPasscode() },
      body: JSON.stringify({
        ...(prev ? { personUrl: prev.url, personSig: prev.sig } : personId ? { personId } : { person: p }),
        ...(garmentId ? { garmentId } : { garment: g }),
        title: garmentTitle(garment),
        consent: true,
        fast: true,
        attempt: attemptId(attempt),
      }),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error("Couldn't connect. Check your internet and press Try on again: nothing is charged twice.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok || (data.code && !STILL_OPEN.includes(data.code))) endAttempt(attempt);
  // An earlier upload expired or was not found: send the photos again, once.
  if (!res.ok && retry && prev && ["INVALID_REQUEST", "BAD_REQUEST", "IMAGE_DOWNLOAD_FAILED"].includes(data.code)) {
    return callApi(personIn, garment, attempt, false, undefined, signal); // the previous layer's link couldn't be used: send that photo instead
  }
  if (!res.ok && retry && (personId || garmentId) && ["INVALID_IMAGE_ID", "NOT_FOUND", "IMAGE_DOWNLOAD_FAILED"].includes(data.code)) {
    forgetIds();
    return callApi(personIn, garment, attempt, false, prev, signal);
  }
  if (res.ok && !data.demo) {
    if (data.personId && !personId && person) await rememberId(person, data.personId);
    if (data.garmentId && !garmentId) await rememberId(garment.image, data.garmentId);
  }
  if (res.status === 401 && data.code === "LOCKED") throw new LockedError(data.error);
  if (data.code === "INSUFFICIENT_CREDITS") throw new Error("This site has used all its try-on credits. Looks you've already made still open.");
  if (res.status === 413) throw new Error("That photo is too large to send. Try a smaller one.");
  if (!res.ok) throw new Error(explain(data, garment) || data.error || "Try-on failed. Please try again.");
  return data;
}

/** Cache keys for each step of a layered try-on: person → +bottom → +top → +jacket. */
async function chainKeys(personPhoto: string, garments: Garment[]) {
  const ordered = layerOrder(garments);
  let key = await fingerprint(personPhoto.slice(-4096), String(personPhoto.length));
  const keys: string[] = [];
  for (const g of ordered) {
    key = await fingerprint(key, g.id, g.image.slice(-2048), String(g.image.length), garmentTitle(g));
    keys.push(key);
  }
  return { ordered, keys };
}

/** The finished try-on for this outfit if it was made before, without spending a credit. */
export async function peekOutfit(pid: string, personPhoto: string, garments: Garment[]): Promise<string | null> {
  if (!garments.length) return null;
  const { keys } = await chainKeys(personPhoto, garments);
  return (await getCached(pid, keys[keys.length - 1])) ?? null;
}

/**
 * Exactly how many credits this outfit will use on this photo. Layers already made in the same order
 * are reused; once one layer has to be made, every layer above it is new too (it goes on a new photo).
 */
export async function creditsNeeded(pid: string, personPhoto: string, garments: Garment[], fresh = false): Promise<number> {
  if (!garments.length) return 0;
  const { keys } = await chainKeys(personPhoto, garments);
  if (fresh) return 1;
  let reused = 0;
  for (const k of keys) {
    if (!(await getCached(pid, k))) break;
    reused++;
  }
  return keys.length - reused;
}

/**
 * Put a whole outfit on the person, one garment at a time (bottom → top → jacket).
 * Each step feeds the previous result in as the new person photo, and every step is cached.
 */
export async function tryOnOutfit(
  pid: string,
  personPhoto: string,
  garments: Garment[],
  onStep?: (step: number, total: number, garment: Garment) => void,
  opts: { fresh?: boolean; signal?: AbortSignal } = {},
): Promise<TryOnResult> {
  const { ordered, keys } = await chainKeys(personPhoto, garments);
  let demo = false;
  let creditsUsed = 0;
  let clothsyMs = 0;
  let link: { url: string; sig: string } | undefined;
  let shown = personPhoto;
  let saved: Promise<string> = Promise.resolve(personPhoto);
  // The finished picture under this layer: its pixels are kept wherever the new piece didn't change anything.
  let under: Promise<string> = saved;
  for (let i = 0; i < ordered.length; i++) {
    const g = ordered[i];
    onStep?.(i + 1, ordered.length, g);
    // "Try again" redoes the last layer; the layers under it are reused.
    const cached = opts.fresh && i === ordered.length - 1 ? undefined : await getCached(pid, keys[i]);
    if (cached) {
      shown = cached;
      saved = Promise.resolve(cached);
      under = saved;
      link = undefined;
      continue;
    }
    // Stopped: don't start another layer, so no more credits are used.
    if (opts.signal?.aborted) throw new DOMException("Stopped", "AbortError");
    const out = await callApi(saved, g, `${pid}:${keys[i]}`, true, link, opts.signal);
    link = out.resultUrl && out.resultSig ? { url: out.resultUrl, sig: out.resultSig } : undefined;
    demo = demo || out.demo;
    if (!out.demo) {
      creditsUsed++;
      clothsyMs += out.timing?.clothsy ?? 0;
    }
    if (out.image) {
      shown = out.image;
      saved = Promise.resolve(out.image);
      if (!out.demo) await setCached(pid, keys[i], out.image);
    } else if (out.resultUrl && out.resultSig) {
      // Show Clothsy's own result now; fetch and keep the app's copy in the background.
      shown = out.resultUrl;
      const key = keys[i], base = under;
      const small = g.category === "shoes" || g.category === "accessory";
      try {
        localStorage.setItem(HOST_KEY, new URL(out.resultUrl).origin);
      } catch {
        /* private mode */
      }
      saved = fetchResult(out.resultUrl, out.resultSig).then(async (raw) => {
        const img = await base.then((b) => restoreOriginal(b, raw, small)).catch(() => raw).then(labelAsAi);
        // If the browser is out of space the look still shows; it just isn't kept.
        await setCached(pid, key, img).catch(() => {});
        return img;
      });
      saved.catch(() => {});
      under = saved;
    }
  }
  return { image: shown, settled: saved, demo, creditsUsed, clothsyMs };
}

/** The app's own copy of a result, kept after Clothsy's link expires. Retries once. */
async function fetchResult(url: string, sig: string, tries = 2): Promise<string> {
  const res = await fetch("/api/result", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-yourdrobe-pass": getPasscode() },
    body: JSON.stringify({ url, sig }),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (res?.ok && data.image) return data.image as string;
  if (tries > 1) return fetchResult(url, sig, tries - 1);
  throw new Error("Couldn't save the result.");
}

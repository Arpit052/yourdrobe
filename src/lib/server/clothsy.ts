import { createHmac, timingSafeEqual } from "node:crypto";
import { Clothsy } from "clothsy-ai";

/** When APP_PASSCODE is set, only people with the code can use the try-on service. */
export function unlocked(req: Request) {
  const code = process.env.APP_PASSCODE;
  if (!code) return true;
  const given = Buffer.from(req.headers.get("x-yourdrobe-pass") ?? "");
  const want = Buffer.from(code);
  return given.length === want.length && timingSafeEqual(given, want);
}

export const client = () => new Clothsy({ baseUrl: process.env.CLOTHSY_BASE_URL || undefined });

const MAX_BYTES = 4 * 1024 * 1024;

export function decodeDataUrl(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Images must be JPEG or PNG.");
  const bytes = Uint8Array.from(Buffer.from(match[2], "base64"));
  if (bytes.byteLength > MAX_BYTES) throw new Error("Each image must be under 4 MB.");
  return { contentType: match[1] as "image/jpeg" | "image/png", bytes };
}

/** Sign a Clothsy result link so the browser can hand it back for the next layer, and nothing else. */
export function signUrl(url: string) {
  return createHmac("sha256", process.env.CLOTHSY_API_KEY || "dev").update(url).digest("hex").slice(0, 32);
}
export function verifyUrl(url: string, sig: string) {
  const want = Buffer.from(signUrl(url));
  const got = Buffer.from(sig || "");
  const safe = url.startsWith("https://") || (Boolean(process.env.CLOTHSY_BASE_URL) && url.startsWith("http://127.0.0.1"));
  return safe && want.length === got.length && timingSafeEqual(want, got);
}

/** Download a result and return it as a high-quality JPEG data URL (results are large PNG or WebP files). */
export async function resultImage(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not download the try-on result.");
  const raw = Buffer.from(await res.arrayBuffer());
  try {
    // Loaded only here, so starting a try-on never waits for the image library.
    const { default: sharp } = await import("sharp");
    const jpg = await sharp(raw)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
      .toBuffer();
    return `data:image/jpeg;base64,${jpg.toString("base64")}`;
  } catch {
    return `data:${res.headers.get("content-type") || "image/jpeg"};base64,${raw.toString("base64")}`;
  }
}

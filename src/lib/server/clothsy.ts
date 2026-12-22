import { timingSafeEqual } from "node:crypto";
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

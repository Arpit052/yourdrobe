import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { Clothsy, ClothsyError, friendlyMessage } from "clothsy-ai";

// A try-on can take up to about a minute; give the function room.
export const maxDuration = 120;

/** When APP_PASSCODE is set, only people with the code can spend try-on credits. */
function unlocked(req: Request) {
  const code = process.env.APP_PASSCODE;
  if (!code) return true;
  const given = Buffer.from(req.headers.get("x-yourdrobe-pass") ?? "");
  const want = Buffer.from(code);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Results come back as large PNG or WebP files; a high-quality JPEG keeps responses small and fast. */
async function toJpeg(buf: Buffer) {
  try {
    return { type: "image/jpeg", data: await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer() };
  } catch {
    return null;
  }
}

const MAX_BYTES = 4 * 1024 * 1024;

type Body = {
  person?: string; // data URL (JPEG/PNG)
  garment?: string; // data URL (JPEG/PNG)
  title?: string;
  consent?: boolean;
};

function decodeDataUrl(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Images must be JPEG or PNG.");
  const bytes = Uint8Array.from(Buffer.from(match[2], "base64"));
  if (bytes.byteLength > MAX_BYTES) throw new Error("Each image must be under 4 MB.");
  return { contentType: match[1] as "image/jpeg" | "image/png", bytes };
}

export async function POST(req: Request) {
  if (!unlocked(req)) return NextResponse.json({ error: "Enter the access code to try things on.", code: "LOCKED" }, { status: 401 });
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!body.person || !body.garment) {
    return NextResponse.json({ error: "A photo of you and a garment are both needed." }, { status: 400 });
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: "Please confirm consent for your photo first." }, { status: 400 });
  }

  let person, garment;
  try {
    person = decodeDataUrl(body.person);
    garment = decodeDataUrl(body.garment);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  // Demo mode: no API key yet, so return the person photo and let the UI show a preview overlay.
  if (!process.env.CLOTHSY_API_KEY) {
    await new Promise((r) => setTimeout(r, 1200));
    return NextResponse.json({ demo: true, image: body.person });
  }

  try {
    const started = Date.now();
    const clothsy = new Clothsy({ baseUrl: process.env.CLOTHSY_BASE_URL || undefined });
    // Upload each photo on its own, so a rejection says which photo it was.
    const upload = (img: typeof person, which: "person" | "garment") =>
      clothsy.images.upload(img.bytes, { contentType: img.contentType, filename: which }).catch((e) => {
        throw Object.assign(e, { which });
      });
    const [personImg, garmentImg] = await Promise.all([upload(person, "person"), upload(garment, "garment")]);

    const result = await clothsy.tryons.run({
      person: { imageId: personImg.id },
      garment: { imageId: garmentImg.id },
      title: body.title?.slice(0, 120) || undefined,
      consent: true,
    });

    // resultUrl expires after 24 hours, so hand the image bytes back for the app to keep.
    const imgRes = await fetch(result.resultUrl);
    if (!imgRes.ok) throw new Error("Could not download the try-on result.");
    const raw = Buffer.from(await imgRes.arrayBuffer());
    const jpg = await toJpeg(raw);
    const type = jpg?.type ?? (imgRes.headers.get("content-type") || "image/jpeg");
    const b64 = (jpg?.data ?? raw).toString("base64");

    return NextResponse.json({
      demo: false,
      image: `data:${type};base64,${b64}`,
      ms: Date.now() - started,
    });
  } catch (e) {
    const status = e instanceof ClothsyError && e.status ? e.status : 500;
    const code = e instanceof ClothsyError ? e.code : undefined;
    // Which photo was the problem: from the upload step, or from the code the try-on returned.
    let which = (e as { which?: string }).which;
    if (!which && code === "PERSON_PHOTO_REJECTED") which = "person";
    if (!which && code === "GARMENT_REJECTED") which = "garment";
    if (e instanceof ClothsyError) console.error("Clothsy error:", code, which ?? "unknown photo", e.message);
    else console.error(e);
    return NextResponse.json({ error: friendlyMessage(e), code, which: which ?? null }, { status });
  }
}

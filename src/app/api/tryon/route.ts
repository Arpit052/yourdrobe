import { NextResponse } from "next/server";
import sharp from "sharp";
import { ClothsyError, friendlyMessage } from "clothsy-ai";
import { client, decodeDataUrl, signUrl, unlocked, verifyUrl } from "@/lib/server/clothsy";

// A try-on can take up to about a minute; give the function room.
export const maxDuration = 120;

/** Results come back as large PNG or WebP files; a high-quality JPEG keeps responses small and fast. */
async function toJpeg(buf: Buffer) {
  try {
    return { type: "image/jpeg", data: await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer() };
  } catch {
    return null;
  }
}

type Body = {
  person?: string; // data URL (JPEG/PNG)
  garment?: string; // data URL (JPEG/PNG)
  personId?: string; // an id from an earlier upload, used instead of the photo
  personUrl?: string; // the previous layer's result, signed by us
  personSig?: string;
  garmentId?: string;
  title?: string;
  consent?: boolean;
};

export async function POST(req: Request) {
  if (!unlocked(req)) return NextResponse.json({ error: "Enter the access code to try things on.", code: "LOCKED" }, { status: 401 });
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const personUrl = body.personUrl && body.personSig && verifyUrl(body.personUrl, body.personSig) ? body.personUrl : undefined;
  // A link we can't vouch for: ask the app to send the photo itself instead.
  if (body.personUrl && !personUrl && !body.person && !body.personId) {
    return NextResponse.json({ error: "Please send the photo again.", code: "INVALID_REQUEST" }, { status: 400 });
  }
  if (!(body.person || body.personId || personUrl) || !(body.garment || body.garmentId)) {
    return NextResponse.json({ error: "A photo of you and a garment are both needed." }, { status: 400 });
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: "Please confirm consent for your photo first." }, { status: 400 });
  }

  let person, garment;
  try {
    person = body.person ? decodeDataUrl(body.person) : null;
    garment = body.garment ? decodeDataUrl(body.garment) : null;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  // Demo mode: no API key yet, so return the person photo and let the UI show a preview overlay.
  if (!process.env.CLOTHSY_API_KEY) {
    await new Promise((r) => setTimeout(r, 1200));
    return NextResponse.json({ demo: true, image: body.person ?? null });
  }

  try {
    const started = Date.now();
    const clothsy = client();
    // Upload each photo on its own (or reuse an earlier upload), so a rejection says which photo it was.
    const upload = async (img: typeof person, id: string | undefined, which: "person" | "garment") => {
      if (!img) return id!;
      try {
        return (await clothsy.images.upload(img.bytes, { contentType: img.contentType, filename: which })).id;
      } catch (e) {
        throw Object.assign(e as object, { which });
      }
    };
    const [personId, garmentId] = await Promise.all([
      personUrl ? Promise.resolve("") : upload(person, body.personId, "person"),
      upload(garment, body.garmentId, "garment"),
    ]);
    const uploaded = Date.now();

    const result = await clothsy.tryons.run({
      person: personUrl ? { url: personUrl } : { imageId: personId },
      garment: { imageId: garmentId },
      title: body.title?.slice(0, 120) || undefined,
      consent: true,
    });
    const generated = Date.now();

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
      timing: { upload: uploaded - started, clothsy: generated - uploaded, finish: Date.now() - generated },
      personId: personId || undefined,
      garmentId,
      resultUrl: result.resultUrl,
      resultSig: signUrl(result.resultUrl),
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

import { NextResponse } from "next/server";
import { ClothsyError, friendlyMessage } from "clothsy-ai";
import { client, decodeDataUrl, resultImage, signUrl, unlocked, verifyUrl } from "@/lib/server/clothsy";

// A try-on can take up to about a minute; give the function room.
export const maxDuration = 120;

type Body = {
  person?: string; // data URL (JPEG/PNG)
  garment?: string; // data URL (JPEG/PNG)
  personId?: string; // an id from an earlier upload, used instead of the photo
  personUrl?: string; // the previous layer's result, signed by us
  personSig?: string;
  garmentId?: string;
  title?: string;
  consent?: boolean;
  /** Answer with Clothsy's result link as soon as it's ready; the app fetches its own copy afterwards. */
  fast?: boolean;
  /** The app's id for this try-on. Asking again with the same id never starts or charges a second one. */
  attempt?: string;
  /** Sent when Try on is pressed: wakes this function and its connection to Clothsy. Uses no credit. */
  ping?: boolean;
};

export async function POST(req: Request) {
  if (!unlocked(req)) return NextResponse.json({ error: "Enter the access code to try things on.", code: "LOCKED" }, { status: 401 });
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.ping) {
    if (process.env.CLOTHSY_API_KEY) await client().account.credits().catch(() => null);
    return NextResponse.json({ ok: true });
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
      idempotencyKey: /^[A-Za-z0-9_-]{8,128}$/.test(body.attempt ?? "") ? body.attempt : undefined,
    });
    const generated = Date.now();

    const timing = { upload: uploaded - started, clothsy: generated - uploaded, finish: 0 };
    const link = { resultUrl: result.resultUrl, resultSig: signUrl(result.resultUrl), personId: personId || undefined, garmentId };
    if (body.fast) return NextResponse.json({ demo: false, ms: Date.now() - started, timing, ...link });

    // resultUrl expires after 24 hours, so hand the image back for the app to keep.
    const image = await resultImage(result.resultUrl);
    timing.finish = Date.now() - generated;
    return NextResponse.json({ demo: false, image, ms: Date.now() - started, timing, ...link });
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

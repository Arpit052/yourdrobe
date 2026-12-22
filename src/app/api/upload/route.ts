import { NextResponse } from "next/server";
import { ClothsyError } from "clothsy-ai";
import { client, decodeDataUrl, unlocked } from "@/lib/server/clothsy";

/**
 * Uploads a photo to Clothsy ahead of time (free, the id lasts 24 hours),
 * so pressing "Try on" doesn't have to wait for the upload.
 */
export async function POST(req: Request) {
  if (!process.env.CLOTHSY_API_KEY) return NextResponse.json({ demo: true });
  if (!unlocked(req)) return NextResponse.json({ code: "LOCKED" }, { status: 401 });
  try {
    const { image } = (await req.json()) as { image?: string };
    if (!image) return NextResponse.json({ error: "No image." }, { status: 400 });
    const img = decodeDataUrl(image);
    const up = await client().images.upload(img.bytes, { contentType: img.contentType, filename: "photo" });
    return NextResponse.json({ id: up.id, expiresAt: up.expiresAt });
  } catch (e) {
    const status = e instanceof ClothsyError && e.status ? e.status : 400;
    return NextResponse.json({ code: e instanceof ClothsyError ? e.code : undefined }, { status });
  }
}

import { NextResponse } from "next/server";
import { resultImage, unlocked, verifyUrl } from "@/lib/server/clothsy";

/** The app's own copy of a try-on result, so it can be kept after Clothsy's link expires. Only links this server signed. */
export async function POST(req: Request) {
  if (!unlocked(req)) return NextResponse.json({ code: "LOCKED" }, { status: 401 });
  try {
    const { url, sig } = (await req.json()) as { url?: string; sig?: string };
    if (!url || !sig || !verifyUrl(url, sig)) return NextResponse.json({ error: "Unknown link." }, { status: 400 });
    return NextResponse.json({ image: await resultImage(url) });
  } catch {
    return NextResponse.json({ error: "Could not fetch the result." }, { status: 502 });
  }
}

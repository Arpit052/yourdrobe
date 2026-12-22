import { NextResponse, connection } from "next/server";
import { Clothsy } from "clothsy-ai";

export async function GET() {
  await connection();
  const locked = Boolean(process.env.APP_PASSCODE);
  if (!process.env.CLOTHSY_API_KEY) return NextResponse.json({ demo: true, credits: null, locked });
  try {
    const credits = await new Clothsy({ baseUrl: process.env.CLOTHSY_BASE_URL || undefined }).account.credits();
    return NextResponse.json({ demo: false, credits, locked });
  } catch {
    return NextResponse.json({ demo: false, credits: null, locked });
  }
}

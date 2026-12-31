import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/appVersion";

export const dynamic = "force-dynamic";

/** Version en ligne, comparée par UpdateModal à celle de la page ouverte. */
export function GET() {
  return NextResponse.json(
    { version: APP_VERSION },
    { headers: { "Cache-Control": "no-store" } }
  );
}

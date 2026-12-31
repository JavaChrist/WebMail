import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/mail/apiAuth";
import { syncAllAccounts } from "@/lib/mail/scheduledSync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Vercel joint `CRON_SECRET` à ses appels ; sans lui, personne ne passe. */
function isScheduler(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  return !!secret && timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}

/** Relève de toutes les boîtes, appelée toutes les 5 minutes (`vercel.json`). */
export async function GET(request: Request) {
  if (!isScheduler(request)) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  }
  try {
    return NextResponse.json(await syncAllAccounts());
  } catch (error) {
    return errorResponse(error, "Erreur de la relève planifiée");
  }
}

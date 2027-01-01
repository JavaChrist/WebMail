import { NextResponse } from "next/server";
import { errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { sendMail } from "@/lib/mail/sendService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    await sendMail(uid, await readJson(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Erreur d'envoi");
  }
}

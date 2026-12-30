import { NextResponse } from "next/server";
import { errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { emptyTrash } from "@/lib/mail/messageActions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { accountId } = await readJson(request);
    return NextResponse.json(await emptyTrash(uid, accountId));
  } catch (error) {
    return errorResponse(error, "Erreur de vidage de la corbeille");
  }
}

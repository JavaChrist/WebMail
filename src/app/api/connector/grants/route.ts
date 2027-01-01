import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { listConnections, removeConnection } from "@/lib/connector/grants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Assistants connectés, pour les réglages. */
export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    return NextResponse.json({ connections: await listConnections(uid) });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des assistants");
  }
}

/** Déconnecte un assistant : ses jetons cessent aussitôt de marcher. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { remove } = await readJson(request);
    if (remove === undefined) throw new ApiError("Requête invalide");
    await removeConnection(uid, remove);
    return NextResponse.json({ connections: await listConnections(uid) });
  } catch (error) {
    return errorResponse(error, "Erreur de déconnexion de l'assistant");
  }
}

import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import {
  approveDocument,
  listDocuments,
  removeDocument,
  saveDocument,
} from "@/lib/connector/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Documents que l'assistant du téléphone peut envoyer, pour les réglages. */
export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    return NextResponse.json({ documents: await listDocuments(uid) });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des documents");
  }
}

/** `save` : nouvelle version ; `id`, `version` et `approved` : accord ; `remove` : suppression. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { save, id, version, approved, remove } = await readJson(request);
    if (save !== undefined) await saveDocument(uid, save);
    else if (typeof approved === "boolean") await approveDocument(uid, id, version, approved);
    else if (remove !== undefined) await removeDocument(uid, remove);
    else throw new ApiError("Requête invalide");
    return NextResponse.json({ documents: await listDocuments(uid) });
  } catch (error) {
    return errorResponse(error, "Erreur de gestion des documents");
  }
}

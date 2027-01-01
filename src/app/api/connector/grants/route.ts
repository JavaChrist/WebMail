import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { resourceOf } from "@/lib/connector/authorizeRequest";
import {
  createKey,
  listConnections,
  removeConnection,
  setAccess,
} from "@/lib/connector/grants";
import { originOf } from "@/lib/connector/http";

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

/**
 * `create` : nom d'un assistant personnel, dont la clé est rendue une seule fois ;
 * `id` et `access` : ses accès ; `remove` : coupe aussitôt l'accès d'un assistant.
 */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { create, id, access, remove } = await readJson(request);
    let key: string | undefined;
    if (create !== undefined) {
      key = await createKey(uid, create, resourceOf(originOf(request)));
    } else if (access && typeof access === "object") {
      await setAccess(uid, id, access as Record<string, unknown>);
    } else if (remove !== undefined) {
      await removeConnection(uid, remove);
    } else {
      throw new ApiError("Requête invalide");
    }
    return NextResponse.json({ connections: await listConnections(uid), key });
  } catch (error) {
    return errorResponse(error, "Erreur de gestion des assistants");
  }
}

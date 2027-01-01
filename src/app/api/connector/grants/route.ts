import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { resourceOf } from "@/lib/connector/authorizeRequest";
import { listActivity } from "@/lib/connector/journal";
import {
  createKey,
  listConnections,
  lockedRights,
  removeConnection,
  setRights,
} from "@/lib/connector/grants";
import { originOf } from "@/lib/connector/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const state = async (uid: string) => {
  const [connections, activity] = await Promise.all([listConnections(uid), listActivity(uid)]);
  return { connections, activity, locked: lockedRights() };
};

/** Assistants connectés et leurs dernières actions, pour les réglages. */
export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    return NextResponse.json(await state(uid));
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des assistants");
  }
}

/**
 * `create` : nom, usage et boîte d'un assistant personnel, dont la clé est rendue une
 * seule fois ; `id` et `rights` : ses droits ; `remove` : coupe aussitôt l'accès d'un assistant.
 */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { create, id, rights, remove } = await readJson(request);
    let key: string | undefined;
    if (create !== undefined) {
      key = await createKey(uid, create, resourceOf(originOf(request)));
    } else if (rights !== undefined) {
      await setRights(uid, id, rights);
    } else if (remove !== undefined) {
      await removeConnection(uid, remove);
    } else {
      throw new ApiError("Requête invalide");
    }
    return NextResponse.json({ ...(await state(uid)), key });
  } catch (error) {
    return errorResponse(error, "Erreur de gestion des assistants");
  }
}

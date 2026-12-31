import { NextResponse } from "next/server";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import {
  MAX_ACTION_MESSAGES,
  MESSAGE_ACTIONS,
  applyMessageAction,
  type MessageAction,
} from "@/lib/mail/messageActions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { ids, action, targetFolderId } = await readJson(request);

    if (!MESSAGE_ACTIONS.includes(action as MessageAction)) {
      throw new ApiError("Action invalide");
    }
    const valid =
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.every((id) => typeof id === "string" && id && !id.includes("/"));
    if (!valid) throw new ApiError("Aucun message indiqué");
    const unique = Array.from(new Set(ids as string[]));
    if (unique.length > MAX_ACTION_MESSAGES) {
      throw new ApiError(`${MAX_ACTION_MESSAGES} messages maximum par requête`);
    }
    if (action === "move" && typeof targetFolderId !== "string") {
      throw new ApiError("Dossier cible requis");
    }

    const result = await applyMessageAction(
      uid,
      unique,
      action as MessageAction,
      targetFolderId as string | undefined
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error, "Erreur d'action sur les messages");
  }
}

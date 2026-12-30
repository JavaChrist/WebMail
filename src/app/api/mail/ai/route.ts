import { NextResponse } from "next/server";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import { runAi, type AiAction } from "@/lib/mail/aiService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const VALID_ACTIONS: AiAction[] = ["translate", "correct", "rephrase"];

export async function POST(request: Request) {
  try {
    await verifyRequest(request);
    const { text, action, targetLang } = await readJson(request);
    if (typeof text !== "string" || !text.trim()) throw new ApiError("Texte vide");
    if (!VALID_ACTIONS.includes(action as AiAction)) {
      throw new ApiError("Action invalide");
    }
    const result = await runAi({
      text,
      action: action as AiAction,
      targetLang:
        typeof targetLang === "string" ? targetLang.slice(0, 40) : undefined,
    });
    return NextResponse.json({ result });
  } catch (error) {
    return errorResponse(error, "Erreur Assistant IA");
  }
}

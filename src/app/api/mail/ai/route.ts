import { NextResponse } from "next/server";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import { MAX_SEGMENTS, runAi, translateSegments, type AiAction } from "@/lib/mail/aiService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const VALID_ACTIONS: AiAction[] = ["translate", "correct", "rephrase"];

export async function POST(request: Request) {
  try {
    await verifyRequest(request);
    const { text, segments, action, targetLang } = await readJson(request);
    const lang = typeof targetLang === "string" ? targetLang.slice(0, 40) : undefined;
    if (action === "translateSegments") {
      if (
        !Array.isArray(segments) ||
        !segments.length ||
        segments.length > MAX_SEGMENTS ||
        !segments.every((s): s is string => typeof s === "string" && !!s.trim())
      ) {
        throw new ApiError("Texte invalide");
      }
      return NextResponse.json({ results: await translateSegments(segments, lang) });
    }
    if (typeof text !== "string" || !text.trim()) throw new ApiError("Texte vide");
    if (!VALID_ACTIONS.includes(action as AiAction)) {
      throw new ApiError("Action invalide");
    }
    const result = await runAi({
      text,
      action: action as AiAction,
      targetLang: lang,
    });
    return NextResponse.json({ result });
  } catch (error) {
    return errorResponse(error, "Erreur Assistant IA");
  }
}

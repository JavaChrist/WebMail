import { NextResponse } from "next/server";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import type { AiAction } from "@/lib/mail/aiClient";
import { MAX_SEGMENTS, runSegments } from "@/lib/mail/aiService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const VALID_ACTIONS: AiAction[] = ["translate", "correct", "rephrase"];

export async function POST(request: Request) {
  try {
    await verifyRequest(request);
    const { segments, action, targetLang } = await readJson(request);
    if (!VALID_ACTIONS.includes(action as AiAction)) {
      throw new ApiError("Action invalide");
    }
    if (
      !Array.isArray(segments) ||
      !segments.length ||
      segments.length > MAX_SEGMENTS ||
      !segments.every((s): s is string => typeof s === "string" && !!s.trim())
    ) {
      throw new ApiError("Texte invalide");
    }
    const lang = typeof targetLang === "string" ? targetLang.slice(0, 40) : undefined;
    return NextResponse.json({
      results: await runSegments(action as AiAction, segments, lang),
    });
  } catch (error) {
    return errorResponse(error, "Erreur Assistant IA");
  }
}

import { NextResponse } from "next/server";
import { adminDb } from "@/config/firebase-admin";
import { summarizeMessage } from "@/lib/mail/aiService";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import {
  isUpToDate,
  MAX_SUMMARIES,
  readLength,
  worthSummary,
} from "@/lib/mail/summary";
import { htmlToPlainText } from "@/lib/mail/text";
import type { MailSummary } from "@/types/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Résume des messages et garde le résultat avec chacun d'eux : un message n'est
 * envoyé à l'assistant qu'une fois par longueur et par langue.
 */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { messageIds, length: asked, lang: language, auto } = await readJson(request);
    if (
      !Array.isArray(messageIds) ||
      !messageIds.length ||
      messageIds.length > MAX_SUMMARIES ||
      !messageIds.every((id): id is string => typeof id === "string" && /^[^/]+$/.test(id))
    ) {
      throw new ApiError("Messages invalides");
    }
    const length = readLength(asked);
    const lang = typeof language === "string" ? language.slice(0, 40) : "français";

    const refs = [...new Set(messageIds)].map((id) => adminDb.collection("mailMessages").doc(id));
    const docs = (await adminDb.getAll(...refs)).filter((d) => d.data()?.userId === uid);
    if (!docs.length) throw new ApiError("Message introuvable", 404);

    const summaries: Record<string, MailSummary> = {};
    const outcomes = await Promise.allSettled(
      docs.map(async (doc) => {
        const data = doc.data()!;
        const known = data.summary as MailSummary | undefined;
        if (known && isUpToDate(known, length, lang)) {
          summaries[doc.id] = known;
          return;
        }
        const text = String(data.contentText || htmlToPlainText(data.contentHtml || "")).trim();
        if (!text) {
          if (auto) return;
          throw new ApiError("Ce message ne contient pas de texte à résumer");
        }
        if (auto && !worthSummary(text)) return;
        const summary: MailSummary = {
          text: await summarizeMessage(String(data.subject ?? ""), text, length, lang),
          length,
          lang,
        };
        summaries[doc.id] = summary;
        await doc.ref.update({ summary });
      })
    );
    const failed = outcomes.find((o) => o.status === "rejected");
    // Un échec isolé ne prive pas des autres résumés.
    if (failed && !Object.keys(summaries).length) throw failed.reason;
    return NextResponse.json({ summaries });
  } catch (error) {
    return errorResponse(error, "Erreur de résumé");
  }
}

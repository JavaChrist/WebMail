import { simpleParser } from "mailparser";
import { ApiError, errorResponse, verifyRequest } from "@/lib/mail/apiAuth";
import { fetchMessageSource } from "@/lib/mail/messageLocator";
import { streamBytes } from "@/lib/mail/streamBytes";
import { isPreviewable } from "@/lib/mail/text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function contentDisposition(inline: boolean, filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const params = new URL(request.url).searchParams;
    const id = params.get("messageId");
    const index = Number(params.get("index") ?? NaN);
    if (!Number.isInteger(index) || index < 0) {
      throw new ApiError("Paramètres invalides");
    }
    const source = await fetchMessageSource(id, uid);
    const file = (await simpleParser(source)).attachments[index];
    if (!file) throw new ApiError("Pièce jointe introuvable", 404);

    // Seuls les formats sans script sont servis tels quels ; tout le reste
    // (HTML, SVG…) est forcé en téléchargement.
    const inline = params.get("disposition") === "inline" && isPreviewable(file.contentType);
    return new Response(streamBytes(file.content), {
      headers: {
        "Content-Type": inline ? file.contentType : "application/octet-stream",
        "Content-Disposition": contentDisposition(inline, file.filename || "piece-jointe"),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error, "Erreur de pièce jointe");
  }
}

import { errorResponse, verifyRequest } from "@/lib/mail/apiAuth";
import { fetchMessageSource } from "@/lib/mail/messageLocator";
import { streamBytes } from "@/lib/mail/streamBytes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Source brute (.eml) d'un message, telle que conservée par le serveur. */
export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const id = new URL(request.url).searchParams.get("messageId");
    return new Response(streamBytes(await fetchMessageSource(id, uid)), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="message.eml"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture de la source");
  }
}

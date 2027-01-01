import { errorResponse } from "@/lib/mail/apiAuth";
import { resourceOf } from "@/lib/connector/authorizeRequest";
import { authenticate } from "@/lib/connector/grants";
import { originOf } from "@/lib/connector/http";
import { serveConnector } from "@/lib/connector/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Adresse à donner à Claude, ChatGPT ou un assistant personnel (MCP). */
async function handle(request: Request) {
  try {
    const origin = originOf(request);
    // ElevenLabs envoie la clé telle que saisie, avec ou sans « Bearer ».
    const token = /^(?:Bearer\s+)?(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    const caller = token ? await authenticate(token, resourceOf(origin)) : null;
    if (!caller) {
      // C'est ce refus qui fait ouvrir l'écran d'autorisation par l'assistant.
      const metadata = `resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`;
      return Response.json(
        { error: token ? "invalid_token" : "unauthorized" },
        {
          status: 401,
          headers: {
            "WWW-Authenticate": `Bearer ${token ? 'error="invalid_token", ' : ""}${metadata}`,
          },
        }
      );
    }
    return await serveConnector(request, { ...caller, origin });
  } catch (error) {
    return errorResponse(error, "Erreur du connecteur");
  }
}

export { handle as GET, handle as POST, handle as DELETE };

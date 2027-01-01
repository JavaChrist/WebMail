import { registeredId } from "@/lib/connector/authorizeRequest";
import { oauthJson } from "@/lib/connector/http";

export const dynamic = "force-dynamic";

/**
 * Enregistrement automatique (RFC 7591), pour un assistant qui ne se présente pas
 * par un document en ligne. Rien n'est stocké : l'identifiant est fixe.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const redirectUris = body?.redirect_uris;
  const clientId = registeredId(redirectUris);
  if (!clientId) {
    return oauthJson(
      { error: "invalid_redirect_uri", error_description: "Only Claude and ChatGPT can register" },
      400
    );
  }
  return oauthJson(
    {
      client_id: clientId,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    201
  );
}

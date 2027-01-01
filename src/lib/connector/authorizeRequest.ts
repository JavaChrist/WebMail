/**
 * Demande de connexion d'un assistant (OAuth 2.1, code + PKCE). Sans dépendance :
 * l'écran d'autorisation et le serveur font le même contrôle.
 */

interface KnownClient {
  name: string;
  /** Identifiant remis par /api/connector/register. */
  id: string;
  /** Origine du document qui décrit l'assistant (CIMD). */
  origin: string;
  redirect: RegExp;
}

/**
 * Seuls ces assistants peuvent demander l'accès, et le code ne part que vers leurs
 * adresses officielles : rien n'est à télécharger ni à enregistrer.
 * https://claude.com/docs/connectors/building/authentication
 * https://developers.openai.com/plugins/build/auth
 */
const CLIENTS: KnownClient[] = [
  {
    name: "Claude",
    id: "claude",
    origin: "https://claude.ai",
    redirect: /^https:\/\/claude\.ai\/api\/mcp\/auth_callback$/,
  },
  {
    name: "ChatGPT",
    id: "chatgpt",
    origin: "https://chatgpt.com",
    redirect:
      /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]{1,200})$/,
  },
];

export const resourceOf = (origin: string) => `${origin}/mcp`;

function findClient(clientId: string, redirectUri: string): KnownClient | undefined {
  return CLIENTS.find(
    (c) =>
      (clientId === c.id || clientId.startsWith(`${c.origin}/`)) && c.redirect.test(redirectUri)
  );
}

/** Identifiant d'un assistant qui s'enregistre, ou `null` si une adresse n'est pas la sienne. */
export function registeredId(redirectUris: unknown): string | null {
  if (!Array.isArray(redirectUris) || !redirectUris.length) return null;
  const client = CLIENTS.find((c) =>
    redirectUris.every((uri) => typeof uri === "string" && c.redirect.test(uri))
  );
  return client?.id ?? null;
}

export interface AuthorizeRequest {
  clientId: string;
  clientName: string;
  redirectUri: string;
  challenge: string;
  state: string | null;
}

export type AuthorizeCheck =
  | { request: AuthorizeRequest }
  /** Demande à refuser sur place : l'adresse de retour n'est pas sûre. */
  | { refused: string }
  /** Erreur à rendre à l'assistant. */
  | { back: string };

/** Adresse de retour. `iss` évite qu'une réponse soit attribuée à un autre serveur (RFC 9207). */
export function answerUrl(
  { redirectUri, state }: Pick<AuthorizeRequest, "redirectUri" | "state">,
  origin: string,
  answer: Record<string, string>
): string {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(answer)) url.searchParams.set(key, value);
  if (state !== null) url.searchParams.set("state", state);
  url.searchParams.set("iss", origin);
  return url.toString();
}

export function checkAuthorize(params: URLSearchParams, origin: string): AuthorizeCheck {
  const get = (name: string) => params.get(name) ?? "";
  const clientId = get("client_id");
  const redirectUri = get("redirect_uri");
  const client = findClient(clientId, redirectUri);
  if (!client) {
    return { refused: "Cette demande ne vient ni de Claude ni de ChatGPT." };
  }
  const request: AuthorizeRequest = {
    clientId,
    clientName: client.name,
    redirectUri,
    challenge: get("code_challenge"),
    state: params.get("state"),
  };
  const back = (error: string, description: string) => ({
    back: answerUrl(request, origin, { error, error_description: description }),
  });
  if (get("response_type") !== "code") {
    return back("unsupported_response_type", "response_type must be code");
  }
  if (
    get("code_challenge_method") !== "S256" ||
    !/^[A-Za-z0-9_-]{43}$/.test(request.challenge)
  ) {
    return back("invalid_request", "PKCE with S256 is required");
  }
  const resource = params.get("resource");
  if (resource && resource !== resourceOf(origin)) {
    return back("invalid_target", "Unknown resource");
  }
  return { request };
}

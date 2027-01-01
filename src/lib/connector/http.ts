import { NextResponse } from "next/server";

/** Adresse publique du site, telle que l'assistant l'a appelée. */
export function originOf(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
    url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Réponses OAuth : jamais gardées en cache (RFC 6749, 5.1). */
export const oauthJson = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Erreur attendue par les clients OAuth ; `code` est un mot-clé normalisé. */
export class OAuthError extends Error {
  constructor(
    readonly code: string,
    description: string
  ) {
    super(description);
  }
}

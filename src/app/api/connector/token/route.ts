import { ApiError } from "@/lib/mail/apiAuth";
import { resourceOf } from "@/lib/connector/authorizeRequest";
import { exchangeCode, refreshTokens } from "@/lib/connector/grants";
import { OAuthError, oauthJson, originOf } from "@/lib/connector/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Remet ses jetons à l'assistant autorisé (RFC 6749). */
export async function POST(request: Request) {
  try {
    const form = new URLSearchParams(await request.text());
    const resource = resourceOf(originOf(request));
    const asked = form.get("resource");
    if (asked && asked !== resource) throw new OAuthError("invalid_target", "Unknown resource");
    switch (form.get("grant_type")) {
      case "authorization_code":
        return oauthJson(await exchangeCode(form, resource));
      case "refresh_token":
        return oauthJson(await refreshTokens(form, resource));
      default:
        throw new OAuthError("unsupported_grant_type", "Unsupported grant_type");
    }
  } catch (error) {
    if (error instanceof OAuthError) {
      return oauthJson({ error: error.code, error_description: error.message }, 400);
    }
    if (error instanceof ApiError && error.status < 500) {
      return oauthJson({ error: "invalid_request", error_description: error.message }, 400);
    }
    console.error("Jetons du connecteur:", error instanceof Error ? error.message : error);
    return oauthJson({ error: "server_error" }, 500);
  }
}

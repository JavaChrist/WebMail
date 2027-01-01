import { NextResponse } from "next/server";
import { originOf } from "@/lib/connector/http";
import { RIGHT_IDS } from "@/lib/connector/rights";

export const dynamic = "force-dynamic";

/** Décrit la connexion des assistants (RFC 8414). */
export function GET(request: Request) {
  const origin = originOf(request);
  return NextResponse.json({
    issuer: origin,
    authorization_endpoint: `${origin}/autoriser`,
    token_endpoint: `${origin}/api/connector/token`,
    registration_endpoint: `${origin}/api/connector/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: RIGHT_IDS,
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  });
}

import { NextResponse } from "next/server";
import { resourceOf } from "@/lib/connector/authorizeRequest";
import { originOf } from "@/lib/connector/http";
import { RIGHT_IDS } from "@/lib/connector/rights";

export const dynamic = "force-dynamic";

/** Indique aux assistants où demander l'accès (RFC 9728). */
export function GET(request: Request) {
  const origin = originOf(request);
  return NextResponse.json({
    resource: resourceOf(origin),
    resource_name: "WebMail",
    authorization_servers: [origin],
    scopes_supported: RIGHT_IDS,
    bearer_methods_supported: ["header"],
  });
}

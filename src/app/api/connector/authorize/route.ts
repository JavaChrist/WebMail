import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { answerUrl, checkAuthorize, resourceOf } from "@/lib/connector/authorizeRequest";
import { createCode } from "@/lib/connector/grants";
import { originOf } from "@/lib/connector/http";
import { readRights } from "@/lib/connector/rights";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** La personne a accepté : rend l'adresse qui ramène à l'assistant avec son code. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);
    const origin = originOf(request);
    const check = checkAuthorize(new URLSearchParams(String(body.query ?? "")), origin);
    if (!("request" in check)) throw new ApiError("Demande de connexion invalide");
    const rights = readRights(body.rights);
    if (!rights.length) throw new ApiError("Choisissez au moins un accès");
    const code = await createCode(uid, check.request, rights, resourceOf(origin));
    return NextResponse.json({ url: answerUrl(check.request, origin, { code }) });
  } catch (error) {
    return errorResponse(error, "Erreur d'autorisation");
  }
}

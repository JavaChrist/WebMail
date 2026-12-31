import { NextResponse } from "next/server";
import { loadOwnedAccount } from "@/lib/mail/accountAccess";
import { syncAccount } from "@/lib/mail/syncService";
import { errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";

// IMAP (sockets TCP) nécessite le runtime Node, pas edge.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// 15 s d'attente si une relève est déjà en cours, puis une passe complète.
export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { accountId } = await readJson(request);
    const account = await loadOwnedAccount(accountId, uid);
    return NextResponse.json(await syncAccount(account));
  } catch (error) {
    return errorResponse(error, "Erreur de synchronisation");
  }
}

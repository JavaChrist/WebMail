import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount, withImap } from "@/lib/mail/accountAccess";
import { errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { accountId } = await readJson(request);
    const account = await loadOwnedAccount(accountId, uid);

    // Information secondaire : un serveur sans QUOTA ou injoignable n'est pas une erreur.
    const quota = await withImap(account, (c) => c.getQuota("INBOX")).catch(
      () => false as const
    );
    const storage = quota ? quota.storage : undefined;
    if (!storage?.limit) {
      return NextResponse.json({ supported: false, usedMb: null, quotaMb: null });
    }
    const usedMb = toMb(storage.usage ?? 0);
    const quotaMb = toMb(storage.limit);
    await adminDb.collection("mailAccounts").doc(account.id).update({
      quotaUsedMb: usedMb,
      quotaTotalMb: quotaMb,
      quotaCheckedAt: Timestamp.now(),
    });
    return NextResponse.json({ supported: true, usedMb, quotaMb });
  } catch (error) {
    return errorResponse(error, "Erreur de quota");
  }
}

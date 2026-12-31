import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { readCredentials } from "@/lib/mail/accountInput";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import { DEFAULT_ACCOUNT_COLOR } from "@/lib/mail/constants";
import { AWAY_REPLIES } from "@/lib/mail/awayReplies";
import { encryptPassword } from "@/lib/mail/crypto";
import { resolveMailHost } from "@/lib/mail/netGuard";
import { SYNC_STATE } from "@/lib/mail/syncLock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Crée ou modifie un compte mail. Le mot de passe est chiffré ICI avec une clé
 * que le navigateur ne connaît pas ; il n'est jamais renvoyé.
 */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);
    const { password, ...connection } = readCredentials(body);
    await Promise.all([
      resolveMailHost(connection.imapServer),
      resolveMailHost(connection.smtpServer),
    ]);

    const now = Timestamp.now();
    const accounts = adminDb.collection("mailAccounts");
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    const fields = {
      ...connection,
      displayName: text(body.displayName).trim().slice(0, 200) || connection.email,
      signature: text(body.signature),
      signatureData:
        body.signatureData && typeof body.signatureData === "object"
          ? body.signatureData
          : null,
      color: text(body.color).slice(0, 20) || DEFAULT_ACCOUNT_COLOR,
      updatedAt: now,
    };

    if (body.accountId) {
      const id = String(body.accountId);
      if (id.includes("/")) throw new ApiError("Compte introuvable", 404);
      const ref = accounts.doc(id);
      const current = (await ref.get()).data();
      if (!current || current.userId !== uid) {
        throw new ApiError("Compte introuvable", 404);
      }
      await ref.update({
        ...fields,
        ...(password ? { password: encryptPassword(password) } : {}),
      });
      return NextResponse.json({ id });
    }

    if (!password) throw new ApiError("Mot de passe requis");
    const encrypted = encryptPassword(password);
    const existing = await accounts.where("userId", "==", uid).count().get();
    const count = existing.data().count;
    const ref = await accounts.add({
      ...fields,
      userId: uid,
      password: encrypted,
      icon: "",
      isActive: count === 0,
      sortOrder: count,
      createdAt: now,
      lastSyncAt: null,
      blockedSenders: [],
    });
    return NextResponse.json({ id: ref.id });
  } catch (error) {
    return errorResponse(error, "Erreur d'enregistrement du compte");
  }
}

/** Supprime par lots les documents d'un compte (sans charger leur contenu). */
async function deleteByAccount(collection: string, accountId: string) {
  let total = 0;
  for (;;) {
    const snap = await adminDb
      .collection(collection)
      .where("accountId", "==", accountId)
      .limit(400)
      .select()
      .get();
    if (snap.empty) return total;
    const batch = adminDb.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
  }
}

/** Supprime un compte et ses données locales ; la boîte mail n'est pas touchée. */
export async function DELETE(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const id = new URL(request.url).searchParams.get("accountId");
    if (!id || id.includes("/")) throw new ApiError("accountId requis");
    const ref = adminDb.collection("mailAccounts").doc(id);
    const account = (await ref.get()).data();
    if (!account || account.userId !== uid) {
      throw new ApiError("Compte introuvable", 404);
    }
    const messages = await deleteByAccount("mailMessages", id);
    const folders = await deleteByAccount("mailFolders", id);
    await deleteByAccount(AWAY_REPLIES, id);
    await adminDb.collection(SYNC_STATE).doc(id).delete();
    await ref.delete();
    return NextResponse.json({ messages, folders });
  } catch (error) {
    return errorResponse(error, "Erreur de suppression du compte");
  }
}

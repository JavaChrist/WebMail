import { NextResponse } from "next/server";
import { adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount, withImap } from "@/lib/mail/accountAccess";
import { ApiError, errorResponse, verifyRequest } from "@/lib/mail/apiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Supprime un dossier personnalisé VIDE, dans l'application et sur le serveur.
 * Un dossier non vide est refusé : ses messages deviendraient inaccessibles.
 */
export async function DELETE(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const folderId = new URL(request.url).searchParams.get("folderId");
    if (!folderId || folderId.includes("/")) throw new ApiError("folderId requis");

    const folders = adminDb.collection("mailFolders");
    const ref = folders.doc(folderId);
    const folder = (await ref.get()).data();
    if (!folder || folder.userId !== uid) {
      throw new ApiError("Dossier introuvable", 404);
    }
    if (folder.systemFolder) {
      throw new ApiError("Un dossier système ne peut pas être supprimé");
    }
    const notEmpty = () =>
      new ApiError("Ce dossier contient des messages : déplacez-les d'abord", 409);
    const local = await adminDb
      .collection("mailMessages")
      .where("primaryFolderId", "==", folderId)
      .limit(1)
      .get();
    if (!local.empty) throw notEmpty();

    if (folder.imapPath) {
      const account = await loadOwnedAccount(folder.accountId, uid);
      await withImap(account, async (client) => {
        const boxes = await client.list();
        const box = boxes.find((b) => b.path === folder.imapPath);
        if (!box) return;
        if (boxes.some((b) => b.parentPath === box.path)) {
          throw new ApiError("Ce dossier contient des sous-dossiers", 409);
        }
        if (!box.flags.has("\\Noselect")) {
          const status = await client.status(box.path, { messages: true });
          if (!status || status.messages) throw notEmpty();
        }
        await client.mailboxDelete(box.path);
      });
    }

    const children = await folders.where("parentFolderId", "==", folderId).get();
    const batch = adminDb.batch();
    children.docs
      .filter((c) => c.data().userId === uid)
      .forEach((c) => batch.update(c.ref, { parentFolderId: null }));
    batch.delete(ref);
    await batch.commit();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Erreur de suppression du dossier");
  }
}

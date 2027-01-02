import { NextResponse } from "next/server";
import { adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount, withImap } from "@/lib/mail/accountAccess";
import { errorResponse, verifyRequest } from "@/lib/mail/apiAuth";
import { loadServerFolders } from "@/lib/mail/imapFolders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Adresses à qui l'utilisateur a déjà écrit, d'après les envoyés de toutes ses
 * boîtes. Lues sur le serveur mail : l'application n'importe qu'un historique
 * limité. Une boîte illisible fait échouer l'ensemble, car une liste incomplète
 * ferait passer de vrais correspondants pour des inconnus.
 */
export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const accounts = await adminDb.collection("mailAccounts").where("userId", "==", uid).get();
    const perAccount = await Promise.all(
      accounts.docs.map(async ({ id }) => {
        const account = await loadOwnedAccount(id, uid);
        const paths = (await loadServerFolders(id))
          .filter((f) => f.folderType === "sent" && f.imapPath)
          .map((f) => f.imapPath);
        return withImap(account, async (client) => {
          const found: string[] = [];
          for (const path of paths) {
            const box = await client.mailboxOpen(path, { readOnly: true });
            if (!box.exists) continue;
            for await (const { envelope } of client.fetch("1:*", { envelope: true })) {
              for (const { address } of [
                ...(envelope?.to ?? []),
                ...(envelope?.cc ?? []),
                ...(envelope?.bcc ?? []),
              ]) {
                if (address) found.push(address.trim().toLowerCase());
              }
            }
          }
          return found;
        });
      })
    );
    return NextResponse.json({ emails: [...new Set(perAccount.flat())] });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des correspondants");
  }
}

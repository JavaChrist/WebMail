import type { ImapFlow } from "imapflow";
import { adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount, withImap } from "./accountAccess";
import { ApiError } from "./apiAuth";
import { loadServerFolders, type ServerFolder } from "./imapFolders";

/** Champs d'un document `mailMessages` utiles pour le retrouver sur le serveur. */
export interface MessageRef {
  id: string;
  messageId: string;
  primaryFolderId: string;
  /** Dossier IMAP réel du message (peut différer du dossier affiché). */
  imapFolderId?: string | null;
  imapUid?: number | null;
}

export interface MessageLocation {
  folder: ServerFolder;
  uid: number;
}

/** Vrai Message-ID (les identifiants internes ne se cherchent pas en IMAP). */
export function isRealMessageId(messageId: string): boolean {
  return /^<[^<>\s]+>$/.test(messageId);
}

async function findByMessageId(
  client: ImapFlow,
  messageId: string
): Promise<number | null> {
  const found = await client.search(
    { header: { "message-id": messageId } },
    { uid: true }
  );
  return Array.isArray(found) && found.length ? Math.max(...found) : null;
}

/**
 * Retrouve un message sur le serveur. L'UID enregistré n'est accepté que si le
 * Message-ID correspond : un UID n'a de sens que dans SON dossier, et l'utiliser
 * ailleurs désignerait un autre e-mail.
 */
export async function locateMessage(
  client: ImapFlow,
  message: MessageRef,
  folders: ServerFolder[]
): Promise<MessageLocation | null> {
  const known = message.imapFolderId || message.primaryFolderId;
  const ordered = folders
    .filter((f) => f.imapPath)
    .sort((a, b) => Number(b.id === known) - Number(a.id === known));
  const real = isRealMessageId(message.messageId);

  for (const folder of ordered) {
    const isKnown = folder.id === known;
    if (!isKnown && !real) break;
    let lock;
    try {
      lock = await client.getMailboxLock(folder.imapPath);
    } catch {
      continue; // dossier disparu du serveur
    }
    try {
      if (isKnown && message.imapUid) {
        const hit = await client.fetchOne(
          String(message.imapUid),
          { uid: true, envelope: true },
          { uid: true }
        );
        if (hit) {
          const same = hit.envelope?.messageId?.trim() === message.messageId;
          if (real ? same : Boolean(message.imapFolderId)) {
            return { folder, uid: hit.uid };
          }
        }
      }
      if (real) {
        const uid = await findByMessageId(client, message.messageId);
        if (uid) return { folder, uid };
      }
    } finally {
      lock.release();
    }
  }
  return null;
}

/**
 * Relit sur le serveur la source brute d'un message appartenant à `uid`.
 * 404 si le message n'existe pas ou n'est plus sur le serveur.
 */
export async function fetchMessageSource(
  id: unknown,
  uid: string
): Promise<Buffer> {
  if (typeof id !== "string" || !id || id.includes("/")) {
    throw new ApiError("Message introuvable", 404);
  }
  const data = (await adminDb.collection("mailMessages").doc(id).get()).data();
  if (!data || data.userId !== uid) throw new ApiError("Message introuvable", 404);

  const account = await loadOwnedAccount(data.accountId, uid);
  const folders = await loadServerFolders(account.id);
  const source = await withImap(account, async (client) => {
    const location = await locateMessage(
      client,
      {
        id,
        messageId: data.messageId ?? "",
        primaryFolderId: data.primaryFolderId,
        imapFolderId: data.imapFolderId,
        imapUid: data.imapUid,
      },
      folders
    );
    if (!location) return null;
    const lock = await client.getMailboxLock(location.folder.imapPath);
    try {
      const hit = await client.fetchOne(
        String(location.uid),
        { uid: true, source: true },
        { uid: true }
      );
      return hit && hit.source ? Buffer.from(hit.source) : null;
    } finally {
      lock.release();
    }
  });
  if (!source) {
    throw new ApiError("Ce message n'est pas sur le serveur de messagerie", 404);
  }
  return source;
}

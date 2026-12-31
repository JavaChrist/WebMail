import type { ImapFlow } from "imapflow";
import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount, withImap } from "./accountAccess";
import { ApiError } from "./apiAuth";
import {
  ensureMailbox,
  loadServerFolders,
  type ServerFolder,
} from "./imapFolders";
import {
  isRealMessageId,
  locateMessage,
  type MessageLocation,
  type MessageRef,
} from "./messageLocator";

export const MESSAGE_ACTIONS = [
  "read",
  "unread",
  "star",
  "unstar",
  "move",
  "delete",
] as const;
export type MessageAction = (typeof MESSAGE_ACTIONS)[number];

/** Nombre maximal de messages traités par requête. */
export const MAX_ACTION_MESSAGES = 100;

const MESSAGES = "mailMessages";

interface LoadedMessage extends MessageRef {
  accountId: string;
}

function toLoaded(id: string, data: DocumentData): LoadedMessage {
  return {
    id,
    accountId: data.accountId,
    messageId: data.messageId ?? "",
    primaryFolderId: data.primaryFolderId,
    imapFolderId: data.imapFolderId ?? null,
    imapUid: data.imapUid ?? null,
  };
}

async function loadMessages(
  ids: string[],
  uid: string
): Promise<LoadedMessage[]> {
  const refs = ids.map((id) => adminDb.collection(MESSAGES).doc(id));
  const snaps = await adminDb.getAll(...refs, {
    fieldMask: [
      "userId",
      "accountId",
      "messageId",
      "primaryFolderId",
      "imapFolderId",
      "imapUid",
    ],
  });
  return snaps.map((snap) => {
    const data = snap.data();
    if (!data || data.userId !== uid) {
      throw new ApiError("Message introuvable", 404);
    }
    return toLoaded(snap.id, data);
  });
}

type Located = LoadedMessage & { location: MessageLocation | null };

/** Exécute `fn` une fois par dossier IMAP, avec les messages qui s'y trouvent. */
async function forEachMailbox(
  client: ImapFlow,
  messages: Located[],
  fn: (folder: ServerFolder, group: Located[], uids: number[]) => Promise<void>
) {
  const groups = new Map<string, Located[]>();
  for (const m of messages) {
    if (!m.location) continue;
    const key = m.location.folder.id;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  for (const group of groups.values()) {
    const folder = (group[0].location as MessageLocation).folder;
    const lock = await client.getMailboxLock(folder.imapPath);
    try {
      await fn(
        folder,
        group,
        group.map((m) => (m.location as MessageLocation).uid)
      );
    } finally {
      lock.release();
    }
  }
}

function check(ok: unknown, what: string) {
  if (!ok) throw new ApiError(`Le serveur de messagerie a refusé ${what}`, 502);
}

async function applyFlag(accountId: string, uid: string, action: MessageAction, messages: LoadedMessage[]) {
  const seen = action === "read" || action === "unread";
  const add = action === "read" || action === "star";
  const batch = adminDb.batch();
  for (const m of messages) {
    batch.update(adminDb.collection(MESSAGES).doc(m.id), {
      [seen ? "read" : "starred"]: add,
      updatedAt: Timestamp.now(),
    });
  }
  await batch.commit();

  if (!messages.some(mayBeOnServer)) return;
  // Le report sur le serveur est secondaire : la lecture reste possible même si
  // la messagerie est momentanément injoignable.
  const account = await loadOwnedAccount(accountId, uid);
  const folders = await loadServerFolders(accountId);
  await withImap(account, async (client) => {
    const located = await locateAll(client, messages, folders);
    await forEachMailbox(client, located, async (_folder, _group, uids) => {
      const flags = [seen ? "\\Seen" : "\\Flagged"];
      if (add) await client.messageFlagsAdd(uids, flags, { uid: true });
      else await client.messageFlagsRemove(uids, flags, { uid: true });
    });
  });
}

/** Faux pour les brouillons purement locaux : inutile de contacter le serveur. */
function mayBeOnServer(m: LoadedMessage): boolean {
  return Boolean(m.imapUid) || isRealMessageId(m.messageId);
}

async function locateAll(
  client: ImapFlow,
  messages: LoadedMessage[],
  folders: ServerFolder[]
): Promise<Located[]> {
  const out: Located[] = [];
  for (const m of messages) {
    out.push({ ...m, location: await locateMessage(client, m, folders) });
  }
  return out;
}

async function applyMove(
  accountId: string,
  uid: string,
  targetFolderId: string,
  messages: LoadedMessage[]
) {
  const folders = await loadServerFolders(accountId);
  const target = folders.find((f) => f.id === targetFolderId);
  if (!target) throw new ApiError("Dossier cible introuvable", 404);

  const account = await loadOwnedAccount(accountId, uid);
  await withImap(account, async (client) => {
    const located = await locateAll(client, messages, folders);
    const save = async (group: Located[], uids?: Map<number, number>) => {
      const batch = adminDb.batch();
      for (const m of group) {
        const newUid = m.location ? uids?.get(m.location.uid) : undefined;
        batch.update(adminDb.collection(MESSAGES).doc(m.id), {
          primaryFolderId: target.id,
          folderIds: [target.id],
          // UID inconnu (serveur sans UIDPLUS) : la prochaine synchro le retrouvera.
          imapFolderId: newUid ? target.id : null,
          imapUid: newUid ?? null,
          altLocations: [],
          updatedAt: Timestamp.now(),
        });
      }
      await batch.commit();
    };

    // Messages absents du serveur (brouillons locaux…) : rangement local seul.
    const localOnly = located.filter((m) => !m.location);
    if (localOnly.length) await save(localOnly);

    const already = located.filter((m) => m.location?.folder.id === target.id);
    if (already.length) {
      await save(already, new Map(already.map((m) => {
        const u = (m.location as MessageLocation).uid;
        return [u, u];
      })));
    }

    const toMove = located.filter(
      (m) => m.location && m.location.folder.id !== target.id
    );
    if (!toMove.length) return;
    const path = await ensureMailbox(client, target, folders);
    await forEachMailbox(client, toMove, async (_folder, group, uids) => {
      const result = await client.messageMove(uids, path, { uid: true });
      check(result, "le déplacement");
      await save(group, result ? result.uidMap : undefined);
    });
  });
}

async function remove(messages: { id: string }[]) {
  const batch = adminDb.batch();
  messages.forEach((m) => batch.delete(adminDb.collection(MESSAGES).doc(m.id)));
  await batch.commit();
}

async function applyDelete(
  accountId: string,
  uid: string,
  messages: LoadedMessage[]
) {
  if (!messages.some(mayBeOnServer)) return remove(messages);
  const account = await loadOwnedAccount(accountId, uid);
  const folders = await loadServerFolders(accountId);
  await withImap(account, async (client) => {
    const located = await locateAll(client, messages, folders);
    const localOnly = located.filter((m) => !m.location);
    if (localOnly.length) await remove(localOnly);
    await forEachMailbox(client, located, async (_folder, group, uids) => {
      check(await client.messageDelete(uids, { uid: true }), "la suppression");
      await remove(group);
    });
  });
}

/**
 * Applique une action à des messages, dans l'application ET sur le serveur
 * IMAP. Renvoie un avertissement si seul le report serveur a échoué.
 */
export async function applyMessageAction(
  uid: string,
  ids: string[],
  action: MessageAction,
  targetFolderId?: string
): Promise<{ warning?: string }> {
  const messages = await loadMessages(ids, uid);
  const accounts = new Map<string, LoadedMessage[]>();
  for (const m of messages) {
    accounts.set(m.accountId, [...(accounts.get(m.accountId) ?? []), m]);
  }
  if (action === "move" && accounts.size > 1) {
    throw new ApiError("Les messages appartiennent à plusieurs comptes", 400);
  }

  let warning: string | undefined;
  for (const [accountId, group] of accounts) {
    if (action === "move") {
      await applyMove(accountId, uid, targetFolderId as string, group);
    } else if (action === "delete") {
      await applyDelete(accountId, uid, group);
    } else {
      try {
        await applyFlag(accountId, uid, action, group);
      } catch (error) {
        warning = error instanceof ApiError ? error.message : "Report IMAP impossible";
        console.warn("Report IMAP différé:", warning);
      }
    }
  }
  return { warning };
}

/**
 * Vide la corbeille par lots : d'abord les messages affichés dans la corbeille
 * mais encore rangés ailleurs sur le serveur (anciens déplacements locaux),
 * puis la boîte elle-même. `pending` : rappeler pour traiter la suite.
 */
export async function emptyTrash(
  uid: string,
  accountId: unknown
): Promise<{ deleted: number; pending: boolean }> {
  const account = await loadOwnedAccount(accountId, uid);
  const folders = await loadServerFolders(account.id);
  const trash = folders.find((f) => f.folderType === "trash");
  if (!trash) throw new ApiError("Dossier Corbeille introuvable", 404);

  const snap = await adminDb
    .collection(MESSAGES)
    .where("primaryFolderId", "==", trash.id)
    .select("accountId", "messageId", "primaryFolderId", "imapFolderId", "imapUid")
    .get();
  const all = snap.docs.map((d) => toLoaded(d.id, d.data()));
  const elsewhere = all.filter(
    (m) => m.imapFolderId !== trash.id && mayBeOnServer(m)
  );
  if (elsewhere.length) {
    const batch = elsewhere.slice(0, MAX_ACTION_MESSAGES);
    await applyDelete(account.id, uid, batch);
    return { deleted: batch.length, pending: true };
  }

  if (trash.imapPath) {
    await withImap(account, async (client) => {
      const lock = await client.getMailboxLock(trash.imapPath);
      try {
        if (client.mailbox && client.mailbox.exists > 0) {
          check(await client.messageDelete("1:*"), "de vider la corbeille");
        }
      } finally {
        lock.release();
      }
    });
  }
  for (let i = 0; i < all.length; i += 400) await remove(all.slice(i, i + 400));
  return { deleted: all.length, pending: false };
}

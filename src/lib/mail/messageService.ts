import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit as fbLimit,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "@/config/firebase";
import type { ComposeDraft, MailAddress, MailMessage } from "@/types/mail";
import { getAccountsByUser } from "./accountService";
import { getFoldersByAccount } from "./folderService";
import { apiJson, currentUid } from "./apiClient";
import { toDate } from "./firestoreMap";
import type { MessageAction } from "./messageActions";
import { htmlToPlainText, makeSnippet, parseAddressList } from "./text";

const COLLECTION = "mailMessages";
/** Limite de l'API d'actions (cf. MAX_ACTION_MESSAGES côté serveur). */
const ACTION_CHUNK = 100;

function normalizeAddress(value: unknown): MailAddress {
  if (typeof value === "string") return { email: value };
  const obj = (value ?? {}) as Record<string, unknown>;
  return {
    email: (obj.email as string) ?? "",
    name: obj.name as string | undefined,
  };
}

function normalizeAddressList(value: unknown): MailAddress[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map(normalizeAddress);
}

function mapMessage(id: string, data: Record<string, unknown>): MailMessage {
  return {
    id,
    userId: data.userId as string,
    accountId: data.accountId as string,
    folderIds: (data.folderIds as string[]) ?? [],
    primaryFolderId: data.primaryFolderId as string,
    messageId: (data.messageId as string) ?? "",
    imapUid: data.imapUid as number | undefined,
    from: normalizeAddress(data.from),
    replyTo: normalizeAddressList(data.replyTo),
    to: normalizeAddressList(data.to),
    cc: normalizeAddressList(data.cc),
    bcc: normalizeAddressList(data.bcc),
    subject: (data.subject as string) ?? "",
    snippet: data.snippet as string | undefined,
    summary: data.summary as MailMessage["summary"],
    contentHtml: data.contentHtml as string | undefined,
    contentText: data.contentText as string | undefined,
    timestamp: toDate(data.timestamp),
    read: Boolean(data.read),
    starred: Boolean(data.starred),
    hasAttachments: Boolean(data.hasAttachments),
    attachments: data.attachments as MailMessage["attachments"],
    flags: data.flags as string[] | undefined,
    isDraft: Boolean(data.isDraft),
    replyToMessageId: data.replyToMessageId as string | undefined,
    forwardMessageId: data.forwardMessageId as string | undefined,
    forwardWhole: Boolean(data.forwardWhole),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

/** Nombre de messages lus par la requête de secours, sans index composite. */
const FALLBACK_LIMIT = 500;

/**
 * Messages les plus récents d'abord. Tant que l'index composite n'est pas
 * déployé, Firestore refuse le tri : on lit alors un lot trié côté client.
 */
async function queryRecent(
  constraints: QueryConstraint[],
  max: number
): Promise<MailMessage[]> {
  const base = [where("userId", "==", currentUid()), ...constraints];
  const run = async (extra: QueryConstraint[]) => {
    const snap = await getDocs(query(collection(db, COLLECTION), ...base, ...extra));
    return snap.docs.map((d) => mapMessage(d.id, d.data()));
  };
  try {
    return await run([orderBy("timestamp", "desc"), fbLimit(max)]);
  } catch (error) {
    if ((error as { code?: string }).code !== "failed-precondition") throw error;
    console.warn("Index Firestore manquant : déployez firestore.indexes.json");
    const list = await run([fbLimit(Math.max(max, FALLBACK_LIMIT))]);
    return list
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, max);
  }
}

export function listMessagesByFolder(
  accountId: string,
  folderId: string,
  max: number
): Promise<MailMessage[]> {
  return queryRecent(
    [where("accountId", "==", accountId), where("primaryFolderId", "==", folderId)],
    max
  );
}

/**
 * Messages de tous les comptes existants. Un compte supprimé autrefois a pu
 * laisser des messages : ils ne peuvent plus être ouverts, on les écarte.
 */
async function queryAllAccounts(
  constraints: QueryConstraint[],
  max: number
): Promise<MailMessage[]> {
  const accounts = await getAccountsByUser(currentUid());
  const known = new Set(accounts.map((a) => a.id));
  const run = async (size: number) => {
    const list = await queryRecent(constraints, size);
    return {
      kept: list.filter((m) => known.has(m.accountId)).slice(0, max),
      complete: list.length < size,
    };
  };
  const first = await run(max);
  if (first.kept.length === max || first.complete || max >= FALLBACK_LIMIT) {
    return first.kept;
  }
  return (await run(FALLBACK_LIMIT)).kept;
}

/**
 * Derniers messages de l'utilisateur (tous comptes) pour la recherche :
 * Firestore n'a pas de recherche plein texte, le filtre est fait côté client.
 */
export function listRecentMessages(max: number): Promise<MailMessage[]> {
  return queryAllAccounts([], max);
}

export function listUnreadMessages(max: number): Promise<MailMessage[]> {
  return queryAllAccounts([where("read", "==", false)], max);
}

/** Derniers messages reçus dans une boîte, ou dans toutes si `accountId` est vide. */
export async function listInboxMessages(max: number, accountId = ""): Promise<MailMessage[]> {
  const accounts = (await getAccountsByUser(currentUid())).filter(
    ({ id }) => !accountId || id === accountId
  );
  const lists = await Promise.all(
    accounts.map(async ({ id }) => {
      const inbox = (await getFoldersByAccount(id)).find((f) => f.folderType === "inbox");
      return inbox ? listMessagesByFolder(id, inbox.id, max) : [];
    })
  );
  return lists
    .flat()
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, max);
}

export async function getMessage(id: string): Promise<MailMessage | null> {
  const snap = await getDoc(doc(db, COLLECTION, id));
  return snap.exists() ? mapMessage(snap.id, snap.data()) : null;
}

/** Compte les messages d'un dossier sans les télécharger. */
export async function countMessages(
  folderId: string,
  unreadOnly = false
): Promise<number> {
  const snap = await getCountFromServer(
    query(
      collection(db, COLLECTION),
      where("userId", "==", currentUid()),
      where("primaryFolderId", "==", folderId),
      ...(unreadOnly ? [where("read", "==", false)] : [])
    )
  );
  return snap.data().count;
}

/** Applique une action dans l'application ET sur le serveur de messagerie. */
export async function runMessageAction(
  ids: string[],
  action: MessageAction,
  targetFolderId?: string
): Promise<void> {
  for (let i = 0; i < ids.length; i += ACTION_CHUNK) {
    await apiJson("/api/mail/messages/actions", {
      ids: ids.slice(i, i + ACTION_CHUNK),
      action,
      targetFolderId,
    });
  }
}

/** Vide la corbeille (application et serveur) ; renvoie le nombre supprimé. */
export async function emptyTrash(accountId: string): Promise<number> {
  let deleted = 0;
  for (let pass = 0; pass < 50; pass++) {
    const res = await apiJson<{ deleted: number; pending: boolean }>(
      "/api/mail/messages/empty-trash",
      { accountId }
    );
    deleted += res.deleted;
    if (!res.pending) return deleted;
  }
  return deleted;
}

/** Crée ou met à jour un brouillon ; renvoie son identifiant. */
export async function saveDraft(
  draft: ComposeDraft,
  draftsFolderId: string,
  from: MailAddress
): Promise<string> {
  const now = Timestamp.now();
  const attachments = draft.forwardAttachments ?? [];
  const payload = {
    userId: currentUid(),
    accountId: draft.accountId,
    folderIds: [draftsFolderId],
    primaryFolderId: draftsFolderId,
    from: { email: from.email, name: from.name ?? "" },
    to: parseAddressList(draft.to),
    cc: parseAddressList(draft.cc),
    bcc: parseAddressList(draft.bcc),
    subject: draft.subject,
    snippet: makeSnippet(htmlToPlainText(draft.body)),
    contentHtml: draft.body,
    contentText: "",
    timestamp: now,
    read: true,
    isDraft: true,
    replyToMessageId: draft.replyToMessageId ?? null,
    forwardMessageId: draft.forwardMessageId ?? null,
    forwardWhole: draft.forwardWhole ?? false,
    hasAttachments: attachments.length > 0,
    attachments,
    updatedAt: now,
  };
  if (draft.draftMessageId) {
    await updateDoc(doc(db, COLLECTION, draft.draftMessageId), payload);
    return draft.draftMessageId;
  }
  const ref = await addDoc(collection(db, COLLECTION), {
    ...payload,
    messageId: `draft_${Date.now()}@webmail`,
    imapUid: null,
    starred: false,
    flags: [],
    createdAt: now,
  });
  return ref.id;
}

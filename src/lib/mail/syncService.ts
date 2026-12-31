import { createHash } from "node:crypto";
import type { ImapFlow, ListResponse } from "imapflow";
import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type WriteBatch,
} from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import type { FolderType } from "@/types/mail";
import {
  FOLDER_LABELS,
  FOLDER_ORDER,
  SYSTEM_FOLDER_TYPES,
  resolveFolderTypeFromImap,
} from "./constants";
import { ConnectionLostError, withImap, type OwnedAccount } from "./accountAccess";
import { mergeSettings, DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { ensureMailbox, loadServerFolders, type ServerFolder } from "./imapFolders";
import { awayState, deservesReply, type Away } from "./away";
import { sendAwayReplies, type AwayTarget } from "./awayReplies";
import { isRealMessageId } from "./messageLocator";
import type { Arrival } from "./notification";
import { notifyArrivals } from "./push";
import { listsSender, runRules } from "./rules";
import { parseMessage, type ParsedMessage } from "./messageParser";
import {
  diffFolder,
  planBackfill,
  planNew,
  type ServerState,
} from "./syncPlan";
import { withSyncLock } from "./syncLock";

const ACCOUNTS = "mailAccounts";
const FOLDERS = "mailFolders";
const MESSAGES = "mailMessages";

/** Budget d'une passe : reste sous `maxDuration` (90 s) même avec un lot en cours. */
const TIME_BUDGET_MS = 35_000;
/** Au-delà, une session coupée n'est pas reprise dans la même requête. */
const RETRY_WINDOW_MS = 28_000;
/** Messages importés par dossier et par passe (nouveaux, puis historique). */
const PER_FOLDER_LIMIT = 60;
/** Messages téléchargés et analysés ensemble (borne la mémoire). */
const CHUNK_SIZE = 10;
/** Derniers messages dont on suit l'état lu / favori / supprimé. */
const RECONCILE_WINDOW = 200;
/** Reprise de l'ancienne version : messages rattachés par dossier, et par lot. */
const ADOPT_WINDOW = 1000;
const ADOPT_CHUNK = 200;
/** Un message plus ancien, rangé en réception par un autre client, n'est pas annoncé. */
const NOTIFY_MAX_AGE_MS = 24 * 3600_000;
/** Précision de `lastSyncedAt` : une écriture par dossier à chaque relève coûterait cher. */
const SYNCED_AT_STEP_MS = 15 * 60_000;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
/** Limites d'un batch Firestore : 500 écritures et ~10 Mio. */
const MAX_BATCH_BYTES = 8_000_000;
const MAX_BATCH_WRITES = 400;

/** Ancienneté maximale de l'historique importé (`MAIL_HISTORY_DAYS`, 90 par défaut). */
function historyStart(): Date {
  const days = Number(process.env.MAIL_HISTORY_DAYS) || 90;
  return new Date(Date.now() - days * 86_400_000);
}

export interface SyncResult {
  synced: number;
  removed: number;
  folders: number;
  /** Il reste des messages à importer : relancer une passe. */
  pending: boolean;
}

interface FolderRecord {
  id: string;
  folderType: FolderType;
  imapPath: string;
  lastSeenUid: number;
  /** `undefined` : dossier synchronisé par l'ancienne version. */
  backfillUid?: number;
  uidValidity: number;
  syncSignature: string;
  lastSyncedAt: number;
}

/** Regroupe les écritures et les envoie avant d'atteindre les limites Firestore. */
class BatchWriter {
  private batch: WriteBatch = adminDb.batch();
  private count = 0;
  private bytes = 0;

  async set(ref: DocumentReference, data: Record<string, unknown>) {
    const size = Buffer.byteLength(JSON.stringify(data), "utf8");
    if (this.bytes + size > MAX_BATCH_BYTES) await this.flush();
    this.batch.set(ref, data);
    this.bytes += size;
    await this.written();
  }
  async update(ref: DocumentReference, data: Record<string, unknown>) {
    this.batch.update(ref, data);
    await this.written();
  }
  async delete(ref: DocumentReference) {
    this.batch.delete(ref);
    await this.written();
  }
  private async written() {
    if (++this.count >= MAX_BATCH_WRITES) await this.flush();
  }
  async flush() {
    if (!this.count) return;
    await this.batch.commit();
    this.batch = adminDb.batch();
    this.count = 0;
    this.bytes = 0;
  }
}

const SPECIAL_USE: Record<string, FolderType> = {
  "\\inbox": "inbox",
  "\\sent": "sent",
  "\\drafts": "drafts",
  "\\junk": "spam",
  "\\trash": "trash",
  "\\archive": "archive",
};

function mailboxType(box: ListResponse): FolderType {
  if (box.path.toUpperCase() === "INBOX") return "inbox";
  return (
    SPECIAL_USE[(box.specialUse ?? "").toLowerCase()] ??
    resolveFolderTypeFromImap(box.name) ??
    "custom"
  );
}

/**
 * Associe les boîtes IMAP aux dossiers de l'application : garantit les dossiers
 * système et crée un dossier personnalisé pour chaque autre boîte.
 */
async function reconcileFolders(
  account: OwnedAccount,
  boxes: ListResponse[]
): Promise<FolderRecord[]> {
  const snap = await adminDb
    .collection(FOLDERS)
    .where("accountId", "==", account.id)
    .get();
  const now = Timestamp.now();
  const batch = adminDb.batch();

  const toRecord = (id: string, d: Record<string, unknown>): FolderRecord => ({
    id,
    folderType: (d.folderType as FolderType) ?? "custom",
    imapPath: (d.imapPath as string) ?? "",
    lastSeenUid: Number(d.lastSeenUid) || 0,
    backfillUid: typeof d.backfillUid === "number" ? d.backfillUid : undefined,
    uidValidity: Number(d.uidValidity) || 0,
    syncSignature: (d.syncSignature as string) ?? "",
    lastSyncedAt:
      d.lastSyncedAt instanceof Timestamp ? d.lastSyncedAt.toMillis() : 0,
  });
  const create = (
    name: string,
    folderType: FolderType,
    imapPath: string
  ): FolderRecord => {
    const ref = adminDb.collection(FOLDERS).doc();
    const data = {
      userId: account.userId,
      accountId: account.id,
      parentFolderId: null,
      name,
      folderType,
      systemFolder: folderType !== "custom",
      sortOrder: FOLDER_ORDER[folderType],
      imapPath,
      unreadCount: 0,
      lastSeenUid: 0,
      uidValidity: 0,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(ref, data);
    return toRecord(ref.id, data);
  };

  const existing = snap.docs.map((d) => toRecord(d.id, d.data()));
  for (const type of SYSTEM_FOLDER_TYPES) {
    if (!existing.some((f) => f.folderType === type)) {
      existing.push(create(FOLDER_LABELS[type], type, ""));
    }
  }

  // Les boîtes annoncées SPECIAL-USE priment sur celles reconnues par leur nom.
  const selectable = boxes
    .filter((b) => !b.flags.has("\\Noselect") && !b.flags.has("\\NonExistent"))
    .sort((a, b) => Number(!!b.specialUse) - Number(!!a.specialUse));
  const paths = new Set(selectable.map((b) => b.path));
  const result: FolderRecord[] = [];

  for (const box of selectable) {
    let folder = existing.find((f) => f.imapPath === box.path);
    if (!folder) {
      const type = mailboxType(box);
      const system =
        type === "custom"
          ? undefined
          : existing.find((f) => f.folderType === type);
      // Une association encore valide est conservée ; une seconde boîte du même
      // type (« Sent » et « Sent Items ») devient un dossier à part entière.
      if (system && !(system.imapPath && paths.has(system.imapPath))) {
        folder = system;
        folder.imapPath = box.path;
        folder.uidValidity = 0;
        batch.update(adminDb.collection(FOLDERS).doc(folder.id), {
          imapPath: box.path,
          updatedAt: now,
        });
      } else {
        folder = create(box.name, "custom", box.path);
        existing.push(folder);
      }
    }
    result.push(folder);
  }
  await batch.commit();
  return result;
}

interface ExistingDoc {
  ref: DocumentReference;
  primaryFolderId: string;
  imapFolderId: string | null;
  imapUid: number | null;
  read: boolean;
  starred: boolean;
}

/** Identifiant donné par l'ancienne version aux messages sans Message-ID. */
const oldIdOf = (uid: number) => `uid_${uid}@imap`;

async function findExisting(
  account: OwnedAccount,
  messageIds: string[]
): Promise<Map<string, ExistingDoc>> {
  const out = new Map<string, ExistingDoc>();
  const unique = Array.from(new Set(messageIds));
  for (let i = 0; i < unique.length; i += 30) {
    const snap = await adminDb
      .collection(MESSAGES)
      .where("accountId", "==", account.id)
      .where("messageId", "in", unique.slice(i, i + 30))
      .select(
        "messageId",
        "primaryFolderId",
        "imapFolderId",
        "imapUid",
        "read",
        "starred"
      )
      .get();
    snap.docs.forEach((d) => {
      const data = d.data();
      out.set(data.messageId, {
        ref: d.ref,
        primaryFolderId: data.primaryFolderId,
        imapFolderId: data.imapFolderId ?? null,
        imapUid: data.imapUid ?? null,
        read: Boolean(data.read),
        starred: Boolean(data.starred),
      });
    });
  }
  return out;
}

/** Message téléchargé, pas encore enregistré. */
interface Arrived {
  uid: number;
  messageId: string;
  parsed: ParsedMessage;
  date: Date;
  /** Arrivée sur le serveur, que l'expéditeur ne peut pas choisir. */
  received: Date;
  read: boolean;
  starred: boolean;
}

class AccountSync {
  synced = 0;
  removed = 0;
  /** Messages enregistrés à annoncer par une notification. */
  private readonly arrivals: Arrival[] = [];

  constructor(
    private readonly client: ImapFlow,
    private readonly account: OwnedAccount,
    private readonly deadline: number,
    private readonly prefs: Settings["mail"]
  ) {
    const away = prefs.aways.find((a) => a.accountId === account.id);
    this.away = awayState(away, Date.now()) === "active" ? away : undefined;
  }

  private readonly away: Away | undefined;
  private readonly awayTargets: AwayTarget[] = [];

  private folders: ServerFolder[] | null = null;
  /** Un message a rejoint un dossier déjà relevé : une autre passe le trouvera. */
  private again = false;

  private get outOfTime() {
    return Date.now() > this.deadline;
  }

  async run(): Promise<SyncResult> {
    try {
      return await this.syncFolders();
    } finally {
      // Même après une coupure : la reprise ne reverra pas ces messages.
      await Promise.all([
        notifyArrivals(this.account, this.arrivals),
        this.away && sendAwayReplies(this.account, this.away, this.awayTargets),
      ]);
    }
  }

  private async syncFolders(): Promise<SyncResult> {
    const records = await reconcileFolders(this.account, await this.client.list());
    // Réception, puis dossiers système, puis les autres en commençant par le
    // moins récemment synchronisé : aucun dossier n'est oublié.
    const rank = (r: FolderRecord) =>
      r.folderType === "inbox" ? 0 : r.folderType !== "custom" ? 1 : 2;
    records.sort((a, b) => rank(a) - rank(b) || a.lastSyncedAt - b.lastSyncedAt);

    let pending = false;
    const visit = async (
      record: FolderRecord,
      fn: (uids: number[]) => Promise<boolean>
    ) => {
      if (this.outOfTime) {
        pending = true;
        return;
      }
      let lock;
      try {
        lock = await this.client.getMailboxLock(record.imapPath);
      } catch (error) {
        if (!this.client.usable) throw error;
        return; // boîte inaccessible : les autres continuent
      }
      try {
        const uids = await this.client.search({ all: true }, { uid: true });
        // `false` = échec de la commande : ne surtout pas conclure « vide ».
        if (!Array.isArray(uids)) return;
        if (await fn(uids)) pending = true;
      } finally {
        lock.release();
      }
    };

    for (const r of records) await visit(r, (uids) => this.syncRecent(r, uids));
    for (const r of records) {
      if (r.backfillUid !== 0) await visit(r, (uids) => this.syncHistory(r, uids));
    }

    await adminDb
      .collection(ACCOUNTS)
      .doc(this.account.id)
      .update({ lastSyncAt: Timestamp.now() });
    return {
      synced: this.synced,
      removed: this.removed,
      folders: records.length,
      pending: pending || this.again,
    };
  }

  private async saveFolder(record: FolderRecord, patch: Partial<FolderRecord>) {
    Object.assign(record, patch);
    await adminDb
      .collection(FOLDERS)
      .doc(record.id)
      .update({ ...patch, updatedAt: Timestamp.now() });
  }

  private async syncRecent(record: FolderRecord, uids: number[]) {
    const mailbox = this.client.mailbox;
    const validity = mailbox ? Number(mailbox.uidValidity) : 0;
    if (validity !== record.uidValidity) await this.resetFolder(record, validity);

    if (record.lastSeenUid === 0) {
      // Premier passage : tout l'existant relève de l'historique.
      const top = uids.length ? Math.max(...uids) : 0;
      await this.saveFolder(record, { lastSeenUid: top, backfillUid: top + 1 });
    } else {
      if (record.backfillUid === undefined && !(await this.adoptLegacy(record, uids))) {
        return true;
      }
      await this.reconcileState(record, uids);
    }

    const fresh = planNew(uids, record.lastSeenUid, PER_FOLDER_LIMIT);
    for (let i = 0; i < fresh.length; i += CHUNK_SIZE) {
      if (this.outOfTime) return true;
      const chunk = fresh.slice(i, i + CHUNK_SIZE);
      await this.importMessages(record, chunk, "new");
      await this.saveFolder(record, { lastSeenUid: Math.max(...chunk) });
    }
    if (Date.now() - record.lastSyncedAt > SYNCED_AT_STEP_MS) {
      await adminDb
        .collection(FOLDERS)
        .doc(record.id)
        .update({ lastSyncedAt: Timestamp.now() });
    }
    return planNew(uids, record.lastSeenUid, 1).length > 0;
  }

  /** UIDVALIDITY a changé : tous les UID connus du dossier sont périmés. */
  private async resetFolder(record: FolderRecord, validity: number) {
    if (record.uidValidity !== 0) {
      const snap = await adminDb
        .collection(MESSAGES)
        .where("imapFolderId", "==", record.id)
        .select()
        .get();
      const writer = new BatchWriter();
      for (const d of snap.docs) {
        await writer.update(d.ref, { imapFolderId: null, imapUid: null });
      }
      await writer.flush();
    }
    record.backfillUid = undefined;
    await this.saveFolder(record, {
      uidValidity: validity,
      lastSeenUid: 0,
      syncSignature: "",
    });
  }

  /**
   * Dossier déjà synchronisé par l'ancienne version : rattache les messages
   * connus à leur UID. Rien d'ancien n'est importé : l'ancienne version
   * supprimait sans prévenir le serveur, et ces messages réapparaîtraient.
   * Renvoie faux si le temps manque : la passe suivante recommence.
   */
  private async adoptLegacy(record: FolderRecord, uids: number[]) {
    const seen = planBackfill(uids, record.lastSeenUid + 1, ADOPT_WINDOW);
    for (let i = 0; i < seen.length; i += ADOPT_CHUNK) {
      if (this.outOfTime) return false;
      await this.importMessages(record, seen.slice(i, i + ADOPT_CHUNK), "adopt");
    }
    await this.saveFolder(record, { backfillUid: 0 });
    return true;
  }

  /** Répercute lu / favori / supprimé faits depuis un autre client. */
  private async reconcileState(record: FolderRecord, uids: number[]) {
    const recent = [...uids].sort((a, b) => a - b).slice(-RECONCILE_WINDOW);
    const server = new Map<number, ServerState>();
    if (recent.length) {
      const list = await this.client.fetchAll(
        recent,
        { uid: true, flags: true },
        { uid: true }
      );
      for (const m of list) {
        server.set(m.uid, {
          seen: m.flags?.has("\\Seen") ?? false,
          flagged: m.flags?.has("\\Flagged") ?? false,
        });
      }
      if (server.size !== recent.length) return; // réponse partielle
    }
    const signature = createHash("sha1")
      .update(
        recent
          .map((u) => `${u}:${Number(server.get(u)?.seen)}${Number(server.get(u)?.flagged)}`)
          .join(",")
      )
      .digest("base64");
    if (signature === record.syncSignature) return;

    // Moins de messages que la fenêtre : elle couvre tout le dossier.
    const from = uids.length > recent.length ? recent[0] : 0;
    const snap = await adminDb
      .collection(MESSAGES)
      .where("imapFolderId", "==", record.id)
      .select("imapUid", "read", "starred", "altLocations")
      .get();
    const alternatives = new Map<string, { folderId: string; uid: number }[]>();
    const local = snap.docs
      .filter((d) => Number(d.data().imapUid) >= from)
      .map((d) => {
        const data = d.data();
        alternatives.set(d.id, data.altLocations ?? []);
        return {
          id: d.id,
          uid: Number(data.imapUid),
          read: Boolean(data.read),
          starred: Boolean(data.starred),
        };
      });
    const { gone, changed } = diffFolder(local, server, record.folderType === "sent");

    const writer = new BatchWriter();
    const now = Timestamp.now();
    for (const doc of changed) {
      await writer.update(adminDb.collection(MESSAGES).doc(doc.id), {
        read: doc.read,
        starred: doc.starred,
        updatedAt: now,
      });
    }
    for (const doc of gone) {
      const ref = adminDb.collection(MESSAGES).doc(doc.id);
      const [next, ...rest] = alternatives.get(doc.id) ?? [];
      if (next) {
        // Le même message existe dans un autre dossier (déplacé ailleurs).
        await writer.update(ref, {
          primaryFolderId: next.folderId,
          folderIds: [next.folderId],
          imapFolderId: next.folderId,
          imapUid: next.uid,
          altLocations: rest,
          updatedAt: now,
        });
      } else {
        await writer.delete(ref);
        this.removed++;
      }
    }
    await writer.flush();
    await this.saveFolder(record, { syncSignature: signature });
  }

  /** Importe une tranche d'historique ; renvoie vrai s'il en reste. */
  private async syncHistory(record: FolderRecord, all: number[]) {
    if (record.backfillUid === undefined) return true;
    // Les 60 derniers messages sont toujours importés, puis on borne par date.
    let uids = all;
    const start = planBackfill(all, record.backfillUid, PER_FOLDER_LIMIT);
    const isFirst = record.backfillUid > record.lastSeenUid;
    if (start.length && !isFirst) {
      const dated = await this.client.search(
        { since: historyStart() },
        { uid: true }
      );
      if (!Array.isArray(dated)) return true;
      uids = dated;
    }
    const todo = planBackfill(uids, record.backfillUid, PER_FOLDER_LIMIT);
    for (let i = 0; i < todo.length; i += CHUNK_SIZE) {
      if (this.outOfTime) return true;
      const chunk = todo.slice(i, i + CHUNK_SIZE);
      await this.importMessages(record, chunk);
      await this.saveFolder(record, { backfillUid: Math.min(...chunk) });
    }
    if (todo.length === PER_FOLDER_LIMIT) return true;
    if (isFirst && todo.length) return false;
    await this.saveFolder(record, { backfillUid: 0 });
    return false;
  }

  /**
   * Enregistre les messages absents de l'application. « adopt » : ne crée rien,
   * rattache seulement les messages déjà connus. « new » : messages qui viennent
   * d'arriver, les seuls que les règles et la liste sûre concernent.
   */
  private async importMessages(
    record: FolderRecord,
    uids: number[],
    mode: "history" | "adopt" | "new" = "history"
  ) {
    const adoptOnly = mode === "adopt";
    const headers = await this.client.fetchAll(
      uids,
      { uid: true, envelope: true, flags: true, internalDate: true },
      { uid: true }
    );
    const idOf = (m: (typeof headers)[number]) =>
      m.envelope?.messageId?.trim() || `uid_${m.uid}@${record.id}`;
    const ids = headers.map(idOf);
    if (adoptOnly) ids.push(...headers.map((m) => oldIdOf(m.uid)));
    const existing = await findExisting(this.account, ids);
    const markSeen: number[] = [];
    const markFlagged: number[] = [];
    const writer = new BatchWriter();
    const now = Timestamp.now();
    const missing = new Map<number, (typeof headers)[number]>();
    const blocked: number[] = [];
    const announce: Arrival[] = [];
    const replies: AwayTarget[] = [];

    for (const m of headers) {
      let known = existing.get(idOf(m));
      if (!known && adoptOnly && !m.envelope?.messageId) {
        const old = existing.get(oldIdOf(m.uid));
        if (old?.primaryFolderId === record.id) known = old;
      }
      if (known && adoptOnly && !known.imapFolderId) {
        // L'ancienne version gardait « lu » et « favori » pour elle : on les
        // transmet au serveur, sinon la synchronisation les effacerait.
        if (known.read && !m.flags?.has("\\Seen")) markSeen.push(m.uid);
        if (known.starred && !m.flags?.has("\\Flagged")) markFlagged.push(m.uid);
      }
      if (known) {
        if (known.imapFolderId === record.id && known.imapUid === m.uid) continue;
        if (!known.imapFolderId || known.imapFolderId === record.id) {
          known.imapFolderId = record.id;
          known.imapUid = m.uid;
          await writer.update(known.ref, {
            messageId: idOf(m),
            imapFolderId: record.id,
            imapUid: m.uid,
          });
        } else {
          await writer.update(known.ref, {
            altLocations: FieldValue.arrayUnion({ folderId: record.id, uid: m.uid }),
          });
        }
      } else if (!adoptOnly) {
        const sender = m.envelope?.from?.[0]?.address?.toLowerCase();
        if (
          record.folderType === "inbox" &&
          sender &&
          listsSender(this.account.blockedSenders, sender) &&
          !listsSender(this.prefs.safeSenders, sender)
        ) {
          blocked.push(m.uid);
        } else {
          missing.set(m.uid, m);
        }
      }
    }

    // Avant d'écrire les rattachements : un échec ici fera tout recommencer.
    for (const [list, flag] of [
      [markSeen, "\\Seen"],
      [markFlagged, "\\Flagged"],
    ] as const) {
      if (list.length && !(await this.client.messageFlagsAdd(list, [flag], { uid: true }))) {
        throw new Error(`Le serveur a refusé de marquer les messages ${flag}`);
      }
    }

    if (missing.size) {
      const sources = await this.client.fetchAll(
        Array.from(missing.keys()),
        { uid: true, source: { maxLength: MAX_SOURCE_BYTES } },
        { uid: true }
      );
      const added = new Set<string>();
      const arrived: Arrived[] = [];
      for (const { uid, source } of sources) {
        const head = missing.get(uid);
        if (!head || !source) continue;
        const messageId = idOf(head);
        if (added.has(messageId)) continue;
        let parsed: ParsedMessage;
        try {
          parsed = await parseMessage(Buffer.from(source));
        } catch {
          console.warn(`Message illisible ignoré (dossier ${record.id}, UID ${uid})`);
          continue;
        }
        added.add(messageId);
        arrived.push({
          uid,
          messageId,
          parsed,
          date: parsed.date ?? new Date(head.internalDate ?? Date.now()),
          received: new Date(head.internalDate ?? Date.now()),
          read:
            record.folderType === "sent" || (head.flags?.has("\\Seen") ?? false),
          starred: head.flags?.has("\\Flagged") ?? false,
        });
      }
      // Avant le tri : un message rangé par une règle mérite aussi une réponse.
      if (mode === "new" && record.folderType === "inbox") {
        replies.push(...this.awaitingReply(arrived));
      }
      const kept = mode === "new" ? await this.sortArrivals(record, arrived) : arrived;
      for (const { uid, messageId, parsed, date, received, read, starred } of kept) {
        const ref = adminDb.collection(MESSAGES).doc();
        if (
          mode === "new" &&
          record.folderType === "inbox" &&
          !read &&
          Date.now() - received.getTime() < NOTIFY_MAX_AGE_MS
        ) {
          announce.push({
            id: ref.id,
            sender: parsed.from.name || parsed.from.email,
            subject: parsed.subject,
          });
        }
        await writer.set(ref, {
          userId: this.account.userId,
          accountId: this.account.id,
          folderIds: [record.id],
          primaryFolderId: record.id,
          messageId,
          references: parsed.references,
          imapFolderId: record.id,
          imapUid: uid,
          from: parsed.from,
          replyTo: parsed.replyTo,
          to: parsed.to,
          cc: parsed.cc,
          subject: parsed.subject,
          snippet: parsed.snippet,
          contentHtml: parsed.contentHtml,
          contentText: parsed.contentText,
          timestamp: Timestamp.fromDate(
            Number.isNaN(date.getTime()) ? new Date() : date
          ),
          read,
          starred,
          hasAttachments: parsed.hasAttachments,
          attachments: parsed.attachments,
          flags: [],
          createdAt: now,
          updatedAt: now,
        });
        this.synced++;
      }
    }
    await writer.flush();
    this.arrivals.push(...announce);
    this.awayTargets.push(...replies);
    if (blocked.length) await this.moveToSpam(blocked);
  }

  /** Messages à qui annoncer l'absence ; ceux que les règles jettent n'en font pas partie. */
  private awaitingReply(arrived: Arrived[]): AwayTarget[] {
    const { away, account } = this;
    if (!away) return [];
    return arrived
      .filter(({ parsed, received }) => deservesReply(away, account.email, { ...parsed, received }))
      .filter(
        ({ parsed }) =>
          runRules(this.prefs.rules, account.id, { ...parsed, text: parsed.contentText })
            .target !== "trash"
      )
      .map(({ parsed, messageId }) => ({
        email: parsed.from.email,
        name: parsed.from.name,
        subject: parsed.subject || "(sans objet)",
        messageId: isRealMessageId(messageId) ? messageId : "",
        references: parsed.references,
      }));
  }

  private async serverFolders(): Promise<ServerFolder[]> {
    this.folders ??= await loadServerFolders(this.account.id);
    return this.folders;
  }

  /** Déplace sur le serveur ; faux si le dossier manque ou si c'est refusé. */
  private async moveTo(
    uids: number[],
    find: (folder: ServerFolder) => boolean
  ): Promise<boolean> {
    const folders = await this.serverFolders();
    const target = folders.find(find);
    if (!target) return false;
    const isNew = !target.imapPath;
    const path = await ensureMailbox(this.client, target, folders);
    const moved = await this.client.messageMove(uids, path, { uid: true });
    if (!moved) return false;
    // Boîte de réception déjà relevée, ou dossier créé à l'instant.
    if (isNew || target.folderType === "inbox") this.again = true;
    return true;
  }

  /** Expéditeurs bloqués : le message part dans le Spam sur le serveur. */
  private async moveToSpam(uids: number[]) {
    await this.moveTo(uids, (f) => f.folderType === "spam");
  }

  /**
   * Applique les règles aux nouveaux messages de la réception, et sort du Spam
   * ceux des expéditeurs sûrs. Un message déplacé sera enregistré en relevant
   * son nouveau dossier ; un message que le serveur refuse de déplacer reste là.
   */
  private async sortArrivals(record: FolderRecord, arrived: Arrived[]) {
    const { rules, safeSenders } = this.prefs;
    if (record.folderType === "spam") {
      const safe = arrived.filter((m) => listsSender(safeSenders, m.parsed.from.email));
      if (!safe.length) return arrived;
      const moved = await this.moveTo(
        safe.map((m) => m.uid),
        (f) => f.folderType === "inbox"
      );
      return moved ? arrived.filter((m) => !safe.includes(m)) : arrived;
    }
    if (record.folderType !== "inbox" || !rules.length) return arrived;

    const folders = await this.serverFolders();
    const seen: number[] = [];
    const flagged: number[] = [];
    const moves = new Map<string, number[]>();
    for (const m of arrived) {
      const outcome = runRules(rules, this.account.id, {
        ...m.parsed,
        text: m.parsed.contentText,
      });
      if (outcome.read && !m.read) {
        m.read = true;
        seen.push(m.uid);
      }
      if (outcome.star && !m.starred) {
        m.starred = true;
        flagged.push(m.uid);
      }
      const { target } = outcome;
      if (!target) continue;
      const folder = folders.find((f) =>
        target === "trash" ? f.folderType === "trash" : f.id === target.folderId
      );
      // Un expéditeur sûr sorti du Spam y retournerait sans fin.
      const loops =
        folder?.folderType === "spam" && listsSender(safeSenders, m.parsed.from.email);
      if (folder && folder.folderType !== "inbox" && !loops) {
        moves.set(folder.id, [...(moves.get(folder.id) ?? []), m.uid]);
      }
    }
    if (seen.length) await this.client.messageFlagsAdd(seen, ["\\Seen"], { uid: true });
    if (flagged.length) {
      await this.client.messageFlagsAdd(flagged, ["\\Flagged"], { uid: true });
    }
    const gone = new Set<number>();
    for (const [folderId, uids] of moves) {
      if (await this.moveTo(uids, (f) => f.id === folderId)) uids.forEach((u) => gone.add(u));
    }
    return arrived.filter((m) => !gone.has(m.uid));
  }
}

async function syncOnce(account: OwnedAccount): Promise<SyncResult> {
  const start = Date.now();
  const saved = await adminDb.collection("userSettings").doc(account.userId).get();
  const { mail } = mergeSettings(DEFAULT_SETTINGS, saved.data());
  const attempt = (deadline: number) =>
    withImap(account, (client) => new AccountSync(client, account, deadline, mail).run());
  try {
    return await attempt(start + TIME_BUDGET_MS);
  } catch (error) {
    // Chaque étape reprend où elle en était : on peut relancer sans doublon,
    // s'il reste assez de temps avant la limite de la requête.
    const now = Date.now();
    if (!(error instanceof ConnectionLostError) || now - start > RETRY_WINDOW_MS) throw error;
    return attempt(Math.max(start + TIME_BUDGET_MS, now + 10_000));
  }
}

/**
 * Relève un compte, une seule relève à la fois. `scheduled` : appel de la tâche
 * planifiée, qui reçoit `null` quand elle doit passer son tour.
 */
export function syncAccount(account: OwnedAccount): Promise<SyncResult>;
export function syncAccount(
  account: OwnedAccount,
  options: { scheduled: true }
): Promise<SyncResult | null>;
export function syncAccount(account: OwnedAccount, { scheduled = false } = {}) {
  return withSyncLock(account.id, scheduled, () => syncOnce(account));
}

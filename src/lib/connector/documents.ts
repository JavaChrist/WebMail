import { createHash } from "node:crypto";
import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "@/lib/mail/apiAuth";
import { MAX_ATTACHMENTS_BYTES, MAX_ATTACHMENTS_MB } from "@/lib/mail/constants";
import { toParis } from "./dates";

/** Fermée au navigateur par `firestore.rules` : tout passe par le serveur. */
const documents = () => adminDb.collection("commercialDocuments");
/** Firestore limite un document à 1 Mo : le fichier est découpé. */
const PART_BYTES = 700_000;
const MAX_DOCUMENTS = 50;

const day = z.union([z.literal(""), z.iso.date()]);
const line = z.string().trim().min(1).max(200);
const inputSchema = z.object({
  id: z.string().regex(/^\w{1,64}$/).optional(),
  title: line,
  subject: line.regex(/^[^\r\n]*$/),
  message: z.string().trim().min(1).max(5000),
  validFrom: day.default(""),
  validUntil: day.default(""),
  /** Absent : le fichier de la version précédente est repris. */
  file: z.object({ name: line, base64: z.string() }).optional(),
});

/** Document commercial, tel que les réglages l'affichent. */
export interface CommercialDocument {
  id: string;
  title: string;
  subject: string;
  message: string;
  validFrom: string;
  validUntil: string;
  filename: string;
  size: number;
  version: number;
  approved: boolean;
}

const view = (id: string, d: DocumentData): CommercialDocument => ({
  id,
  title: d.title,
  subject: d.subject,
  message: d.message,
  validFrom: d.validFrom,
  validUntil: d.validUntil,
  filename: d.filename,
  size: d.size,
  version: d.version,
  approved: d.approved === true,
});

const digest = (content: Buffer) => createHash("sha256").update(content).digest("hex");

export async function listDocuments(uid: string): Promise<CommercialDocument[]> {
  const snap = await documents().where("userId", "==", uid).get();
  return snap.docs
    .map((d) => view(d.id, d.data()))
    .sort((a, b) => a.title.localeCompare(b.title, "fr"));
}

async function ownDocument(uid: string, id: unknown) {
  if (typeof id === "string" && /^\w{1,64}$/.test(id)) {
    const ref = documents().doc(id);
    const data = (await ref.get()).data();
    if (data?.userId === uid) return { ref, data };
  }
  throw new ApiError("Document introuvable", 404);
}

/** Enregistre une nouvelle version, à approuver de nouveau avant tout envoi. */
export async function saveDocument(uid: string, value: unknown): Promise<void> {
  const parsed = inputSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("Document incomplet ou invalide");
  const { id, file, ...fields } = parsed.data;
  if (fields.validFrom && fields.validUntil && fields.validUntil < fields.validFrom) {
    throw new ApiError("La fin de validité précède son début");
  }
  const previous = id ? await ownDocument(uid, id) : null;
  if (!previous && (await documents().where("userId", "==", uid).count().get()).data().count >= MAX_DOCUMENTS) {
    throw new ApiError(`${MAX_DOCUMENTS} documents au maximum`);
  }
  const ref = previous?.ref ?? documents().doc();
  const version = (previous?.data.version ?? 0) + 1;
  let stored: DocumentData;
  if (file) {
    const content = Buffer.from(file.base64, "base64");
    if (content.subarray(0, 5).toString("latin1") !== "%PDF-") {
      throw new ApiError("Le fichier doit être un PDF");
    }
    if (content.length > MAX_ATTACHMENTS_BYTES) {
      throw new ApiError(`Fichier trop lourd : ${MAX_ATTACHMENTS_MB} Mo au plus`, 413);
    }
    const parts = Math.ceil(content.length / PART_BYTES);
    // Une partie par écriture : ensemble, elles dépasseraient la taille d'une requête.
    for (let i = 0; i < parts; i++) {
      await ref
        .collection("parts")
        .doc(`${version}-${i}`)
        .set({ data: content.subarray(i * PART_BYTES, (i + 1) * PART_BYTES) });
    }
    const name = file.name.replace(/[\\/:*?"<>|\r\n]+/g, "-").replace(/(\.pdf)?$/i, ".pdf");
    stored = { filename: name, size: content.length, sha256: digest(content), parts, fileVersion: version };
  } else if (previous) {
    const { filename, size, sha256, parts, fileVersion } = previous.data;
    stored = { filename, size, sha256, parts, fileVersion };
  } else throw new ApiError("Ajoutez un fichier PDF");
  await ref.set({
    userId: uid,
    ...fields,
    ...stored,
    version,
    approved: false,
    approvedAt: null,
    updatedAt: Timestamp.now(),
  });
}

/** Approuve la version que la personne a sous les yeux, ou retire l'approbation. */
export async function approveDocument(uid: string, id: unknown, version: unknown, approved: boolean) {
  const { ref } = await ownDocument(uid, id);
  await adminDb.runTransaction(async (tx) => {
    if ((await tx.get(ref)).data()?.version !== version) {
      throw new ApiError("Ce document a changé : relisez-le avant de l'approuver", 409);
    }
    tx.update(ref, { approved, approvedAt: approved ? Timestamp.now() : null });
  });
}

export async function removeDocument(uid: string, id: unknown) {
  await adminDb.recursiveDelete((await ownDocument(uid, id)).ref);
}

export function isSendable(d: Pick<CommercialDocument, "approved" | "validFrom" | "validUntil">) {
  const today = toParis(new Date()).slice(0, 10);
  return (
    d.approved === true &&
    (!d.validFrom || d.validFrom <= today) &&
    (!d.validUntil || today <= d.validUntil)
  );
}

/** Document prêt à partir, son contenu comparé à celui qui a été approuvé. */
export async function loadSendable(uid: string, id: string) {
  const { ref, data } = await ownDocument(uid, id);
  const document = view(ref.id, data);
  if (!isSendable(document)) throw new ApiError("Document introuvable", 404);
  const parts = await Promise.all(
    Array.from({ length: data.parts }, (_, i) =>
      ref.collection("parts").doc(`${data.fileVersion}-${i}`).get()
    )
  );
  const content = Buffer.concat(parts.map((p) => Buffer.from(p.data()?.data ?? [])));
  if (digest(content) !== data.sha256) throw new ApiError("Document illisible : préviens la personne");
  return { document, content };
}

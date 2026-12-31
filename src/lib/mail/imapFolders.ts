import type { ImapFlow } from "imapflow";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "./apiAuth";

export interface ServerFolder {
  id: string;
  accountId: string;
  name: string;
  folderType: string;
  systemFolder: boolean;
  parentFolderId: string | null;
  imapPath: string;
}

export async function loadServerFolders(
  accountId: string
): Promise<ServerFolder[]> {
  const snap = await adminDb
    .collection("mailFolders")
    .where("accountId", "==", accountId)
    .get();
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      accountId,
      name: String(data.name ?? ""),
      folderType: String(data.folderType ?? "custom"),
      systemFolder: Boolean(data.systemFolder),
      parentFolderId: data.parentFolderId ?? null,
      imapPath: String(data.imapPath ?? ""),
    };
  });
}

/**
 * Renvoie le chemin IMAP du dossier. Un dossier créé dans l'application
 * n'existe pas encore sur le serveur : il y est créé à la première utilisation.
 */
export async function ensureMailbox(
  client: ImapFlow,
  folder: ServerFolder,
  folders: ServerFolder[]
): Promise<string> {
  if (folder.imapPath) return folder.imapPath;
  if (folder.folderType === "inbox") {
    folder.imapPath = "INBOX";
  } else {
    const parent = folders.find((f) => f.id === folder.parentFolderId);
    const name = folder.name.replace(/[/\\.%*"\r\n]+/g, "-").trim();
    if (!name) throw new ApiError("Nom de dossier invalide", 400);
    const created = await client.mailboxCreate(
      parent?.imapPath ? [parent.imapPath, name] : [name]
    );
    folder.imapPath = created.path;
  }
  await adminDb.collection("mailFolders").doc(folder.id).update({
    imapPath: folder.imapPath,
    updatedAt: Timestamp.now(),
  });
  return folder.imapPath;
}

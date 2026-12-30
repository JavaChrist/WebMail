import {
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  doc,
  writeBatch,
  arrayRemove,
  arrayUnion,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/config/firebase";
import type { MailAccount, SignatureData } from "@/types/mail";
import { apiFetch, apiJson } from "./apiClient";
import { DEFAULT_ACCOUNT_COLOR } from "./constants";
import { toDate } from "./firestoreMap";
import { createDefaultFolders } from "./folderService";

const COLLECTION = "mailAccounts";

/** Valeurs du formulaire de compte. */
export interface MailAccountFormValues {
  email: string;
  displayName: string;
  /** Vide = conserver le mot de passe enregistré. */
  password: string;
  signature: string;
  signatureData: SignatureData | null;
  imapServer: string;
  imapPort: number;
  imapSecure: boolean;
  smtpServer: string;
  smtpPort: number;
  smtpSecure: boolean;
  color: string;
}

function mapAccount(id: string, data: Record<string, unknown>): MailAccount {
  return {
    id,
    userId: data.userId as string,
    email: data.email as string,
    displayName: (data.displayName as string) ?? (data.email as string),
    signature: data.signature as string | undefined,
    signatureData: (data.signatureData as SignatureData) ?? null,
    imapServer: (data.imapServer as string) ?? "",
    imapPort: (data.imapPort as number) ?? 993,
    imapSecure: data.imapSecure !== undefined ? Boolean(data.imapSecure) : true,
    smtpServer: (data.smtpServer as string) ?? "",
    smtpPort: (data.smtpPort as number) ?? 587,
    smtpSecure: Boolean(data.smtpSecure),
    color: (data.color as string) ?? DEFAULT_ACCOUNT_COLOR,
    icon: data.icon as string | undefined,
    isActive: Boolean(data.isActive),
    sortOrder: (data.sortOrder as number) ?? 0,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    lastSyncAt: data.lastSyncAt ? toDate(data.lastSyncAt) : null,
    quotaUsedMb:
      typeof data.quotaUsedMb === "number" ? (data.quotaUsedMb as number) : null,
    quotaTotalMb:
      typeof data.quotaTotalMb === "number"
        ? (data.quotaTotalMb as number)
        : null,
    quotaCheckedAt: data.quotaCheckedAt ? toDate(data.quotaCheckedAt) : null,
    blockedSenders: Array.isArray(data.blockedSenders)
      ? (data.blockedSenders as string[])
      : [],
  };
}

/** Ajoute une adresse à la liste des expéditeurs bloqués du compte (scoping strict). */
export async function addBlockedSender(
  accountId: string,
  email: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, accountId), {
    blockedSenders: arrayUnion(email.trim().toLowerCase()),
    updatedAt: Timestamp.now(),
  });
}

export async function removeBlockedSender(
  accountId: string,
  email: string
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, accountId), {
    blockedSenders: arrayRemove(email),
    updatedAt: Timestamp.now(),
  });
}

export async function getAccountsByUser(
  userId: string
): Promise<MailAccount[]> {
  const q = query(collection(db, COLLECTION), where("userId", "==", userId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => mapAccount(d.id, d.data()))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Crée ou modifie un compte. Le mot de passe est chiffré côté serveur. */
export async function saveAccount(
  userId: string,
  values: MailAccountFormValues,
  accountId?: string
): Promise<void> {
  const { id } = await apiJson<{ id: string }>("/api/mail/accounts", {
    ...values,
    accountId,
  });
  if (!accountId) await createDefaultFolders(userId, id);
}

export interface ConnectionTestResult {
  ok: boolean;
  imapError: string | null;
  smtpError: string | null;
}

export function testConnection(
  values: MailAccountFormValues,
  accountId?: string
): Promise<ConnectionTestResult> {
  return apiJson("/api/mail/test-connection", { ...values, accountId });
}

/** Supprime le compte, ses dossiers et ses messages (rien sur le serveur mail). */
export async function deleteAccount(
  accountId: string
): Promise<{ folders: number; messages: number }> {
  const res = await apiFetch(
    `/api/mail/accounts?accountId=${encodeURIComponent(accountId)}`,
    { method: "DELETE" }
  );
  return res.json();
}

export async function setActiveAccount(
  userId: string,
  accountId: string
): Promise<void> {
  const accounts = await getAccountsByUser(userId);
  const batch = writeBatch(db);
  accounts.forEach((acc) => {
    batch.update(doc(db, COLLECTION, acc.id), {
      isActive: acc.id === accountId,
    });
  });
  await batch.commit();
}

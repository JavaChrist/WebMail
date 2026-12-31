import { randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "./apiAuth";
import { nextTryDelay } from "./syncPlan";

/** Réservé au serveur : `firestore.rules` en refuse l'accès au navigateur. */
export const SYNC_STATE = "syncState";
/** Plus long que la plus longue relève : un serveur tombé libère la place seul. */
const LEASE_MS = 80_000;
/** Attente d'une relève demandée par l'utilisateur, si une autre est en cours. */
const WAIT_MS = 15_000;
const POLL_MS = 1_500;

const state = (accountId: string) => adminDb.collection(SYNC_STATE).doc(accountId);
const millis = (value: unknown) => (value instanceof Timestamp ? value.toMillis() : 0);

/** Prend la place si elle est libre ; renvoie le nom du détenteur. */
async function acquire(accountId: string, scheduled: boolean): Promise<string | null> {
  return adminDb.runTransaction(async (tx) => {
    const data = (await tx.get(state(accountId))).data();
    const now = Date.now();
    if (millis(data?.until) > now) return null;
    if (scheduled && millis(data?.retryAt) > now) return null;
    const holder = randomUUID();
    tx.set(
      state(accountId),
      { holder, until: Timestamp.fromMillis(now + LEASE_MS) },
      { merge: true }
    );
    return holder;
  });
}

/** Libère la place, sauf si elle a expiré et qu'une autre relève l'a reprise. */
async function release(accountId: string, holder: string, failed: boolean) {
  await adminDb.runTransaction(async (tx) => {
    const data = (await tx.get(state(accountId))).data();
    if (data?.holder !== holder) return;
    const failures = failed ? (Number(data.failures) || 0) + 1 : 0;
    tx.set(state(accountId), {
      failures,
      ...(failures && {
        retryAt: Timestamp.fromMillis(Date.now() + nextTryDelay(failures)),
      }),
    });
  });
}

/**
 * Une seule relève à la fois par compte : deux en parallèle enregistreraient
 * deux fois les mêmes messages. La tâche planifiée passe son tour (`null`) si la
 * place est prise ou si le compte vient d'échouer ; l'utilisateur, lui, attend.
 */
export async function withSyncLock<T>(
  accountId: string,
  scheduled: boolean,
  fn: () => Promise<T>
): Promise<T | null> {
  const giveUp = Date.now() + (scheduled ? 0 : WAIT_MS);
  let holder = await acquire(accountId, scheduled);
  while (!holder && Date.now() < giveUp) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    holder = await acquire(accountId, scheduled);
  }
  if (!holder) {
    if (scheduled) return null;
    throw new ApiError("Une relève de cette boîte est déjà en cours, réessayez dans un instant", 409);
  }
  let failed = true;
  try {
    const result = await fn();
    failed = false;
    return result;
  } finally {
    await release(accountId, holder, failed).catch((error) =>
      console.error("Relève non libérée:", error instanceof Error ? error.message : error)
    );
  }
}

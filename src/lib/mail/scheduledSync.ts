import { adminAuth, adminDb } from "@/config/firebase-admin";
import { loadOwnedAccount } from "./accountAccess";
import { isAllowed } from "./apiAuth";
import { withSyncLock } from "./syncLock";
import { syncAccount } from "./syncService";

/** Plus aucune relève ne commence après ce délai (la fonction a 180 s). */
const START_WINDOW_MS = 90_000;
const PARALLEL = 3;
/** Un message sorti du Spam ou un gros arrivage demandent une autre passe. */
const MAX_PASSES = 3;

/** Utilisateurs qui existent encore et ont le droit d'utiliser l'application. */
async function activeUsers(uids: string[]): Promise<Set<string>> {
  const active = new Set<string>();
  for (let i = 0; i < uids.length; i += 100) {
    const { users } = await adminAuth.getUsers(
      uids.slice(i, i + 100).map((uid) => ({ uid }))
    );
    users
      .filter((u) => !u.disabled && isAllowed(u.email))
      .forEach((u) => active.add(u.uid));
  }
  return active;
}

export interface ScheduledResult {
  accounts: number;
  /** Boîtes laissées de côté : déjà en cours, en échec récent ou temps écoulé. */
  skipped: number;
  failed: number;
  synced: number;
}

/** Relève chaque boîte, la plus anciennement relevée d'abord. */
export async function syncAllAccounts(): Promise<ScheduledResult> {
  const giveUp = Date.now() + START_WINDOW_MS;
  const snap = await adminDb.collection("mailAccounts").select("userId", "lastSyncAt").get();
  const owned = snap.docs.filter((d) => typeof d.data().userId === "string");
  const users = await activeUsers(Array.from(new Set(owned.map((d) => d.data().userId))));
  const age = (d: (typeof owned)[number]) => d.data().lastSyncAt?.toMillis?.() ?? 0;
  const queue = owned
    .filter((d) => users.has(d.data().userId))
    .sort((a, b) => age(a) - age(b));
  const result: ScheduledResult = { accounts: queue.length, skipped: 0, failed: 0, synced: 0 };

  const worker = async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      if (Date.now() > giveUp) {
        result.skipped++;
        continue;
      }
      try {
        // Un mot de passe illisible compte comme un échec : il est réessayé de
        // moins en moins souvent, comme un mot de passe refusé.
        const account = await loadOwnedAccount(doc.id, doc.data().userId).catch((error) =>
          withSyncLock(doc.id, true, () => Promise.reject(error))
        );
        if (!account) {
          result.skipped++;
          continue;
        }
        for (let pass = 0; pass < MAX_PASSES; pass++) {
          const done = await syncAccount(account, { scheduled: true });
          if (!done) {
            if (!pass) result.skipped++;
            break;
          }
          result.synced += done.synced;
          if (!done.pending || Date.now() > giveUp) break;
        }
      } catch (error) {
        result.failed++;
        console.error(
          `Relève planifiée échouée (${doc.id}):`,
          error instanceof Error ? error.message : error
        );
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  console.log("Relève planifiée :", JSON.stringify(result));
  return result;
}

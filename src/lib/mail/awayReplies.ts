import { createHash, randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { createSmtpTransport, type OwnedAccount } from "./accountAccess";
import { AWAY_REPEAT_MS, type Away } from "./away";

/** Réservé au serveur : qui a déjà reçu la réponse, sans l'adresse en clair. */
export const AWAY_REPLIES = "awayReplies";
/** Garde-fou contre un afflux : au-delà, personne n'attend une réponse polie. */
const MAX_PER_SYNC = 25;
const TIME_BUDGET_MS = 15_000;

export interface AwayTarget {
  email: string;
  name?: string;
  subject: string;
  /** Vide si le message n'a pas d'identifiant réel. */
  messageId: string;
  references: string[];
}

const recordRef = (accountId: string, email: string) =>
  adminDb
    .collection(AWAY_REPLIES)
    .doc(createHash("sha256").update(`${accountId}:${email.toLowerCase()}`).digest("hex"));

/** Réserve l'envoi ; faux si la personne a déjà été prévenue. */
async function claim(accountId: string, email: string, since: number): Promise<boolean> {
  const ref = recordRef(accountId, email);
  return adminDb.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const at = data?.at instanceof Timestamp ? data.at.toMillis() : 0;
    if (data?.since === since && Date.now() - at < AWAY_REPEAT_MS) return false;
    tx.set(ref, { accountId, since, at: Timestamp.now() });
    return true;
  });
}

/** Envoie les réponses d'absence ; un échec n'arrête jamais la relève. */
export async function sendAwayReplies(account: OwnedAccount, away: Away, targets: AwayTarget[]) {
  if (!targets.length) return;
  const giveUp = Date.now() + TIME_BUDGET_MS;
  let transport: Awaited<ReturnType<typeof createSmtpTransport>> | undefined;
  try {
    for (const target of targets.slice(0, MAX_PER_SYNC)) {
      if (Date.now() > giveUp) break;
      if (!(await claim(account.id, target.email, away.since))) continue;
      try {
        transport ??= await createSmtpTransport(account);
        await transport.sendMail({
          messageId: `<${randomUUID()}@${account.email.split("@")[1]}>`,
          from: { name: account.displayName, address: account.email },
          to: { name: target.name ?? "", address: target.email },
          subject: away.subject.trim() || `Réponse automatique : ${target.subject}`.slice(0, 250),
          text: away.text,
          ...(target.messageId && {
            inReplyTo: target.messageId,
            references: [...target.references, target.messageId].slice(-20),
          }),
          headers: {
            "Auto-Submitted": "auto-replied",
            "X-Auto-Response-Suppress": "All",
          },
        });
      } catch (error) {
        // Le prochain message de cette personne aura une nouvelle chance.
        await recordRef(account.id, target.email).delete();
        throw error;
      }
    }
  } catch (error) {
    console.error(
      `Message d'absence non envoyé (${account.id}):`,
      error instanceof Error ? error.message : error
    );
  } finally {
    transport?.close();
  }
}

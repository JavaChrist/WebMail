import { randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { UncertainSendError } from "@/lib/mail/accountAccess";
import { ApiError } from "@/lib/mail/apiAuth";
import type { Author } from "@/lib/mail/sendService";
import { toParis } from "./dates";
import { confirmSending, grants, requireSending, type Caller } from "./grants";
import { fingerprint } from "./tokens";

type State = "en_attente" | "envoyé" | "refusé" | "incertain";

interface Attempt {
  id: string;
  print: string;
  state: State;
  at: Timestamp;
}

const DAY_MS = 86_400_000;
/** Un même message n'est jamais renvoyé au même destinataire pendant ce délai. */
const KEPT_MS = 7 * DAY_MS;
const PAUSE_MS = 60_000;

const MESSAGES: Record<Exclude<State, "refusé">, string> = {
  envoyé: "Message envoyé.",
  incertain:
    "Le message est peut-être parti. Ne le renvoie pas, même reformulé : la personne vérifiera.",
  en_attente: "Un envoi à ce destinataire est en cours. Ne le renvoie pas.",
};
const answer = (status: Exclude<State, "refusé">, message = MESSAGES[status]) => ({
  status,
  message,
});

export interface Delivery {
  right: "send" | "documents";
  mailbox: string;
  recipient: string;
  /** Ce qui fait que deux demandes sont la même. */
  content: string[];
  perDay: number;
  perRecipient: number;
  /** Une minute entre deux messages au même tiers. */
  pause: boolean;
  send: (author: Author) => Promise<{ copied: boolean }>;
}

/**
 * Seul chemin d'envoi des assistants. L'envoi est inscrit AVANT de partir, dans un
 * document par destinataire : deux demandes simultanées ne passent pas ensemble, et
 * une coupure laisse une trace qui bloque toute nouvelle tentative.
 */
export async function deliver({ uid, grantId, name }: Caller, delivery: Delivery) {
  const { right, mailbox, perDay, perRecipient, pause } = delivery;
  const recipient = delivery.recipient.trim().toLowerCase();
  const grantRef = grants().doc(grantId);
  const ref = adminDb.collection("connectorSends").doc(fingerprint("recipient", uid, recipient));
  const print = fingerprint("content", uid, mailbox, recipient, ...delivery.content);
  const id = randomUUID();
  const day = toParis(new Date()).slice(0, 10);
  const read = (data: FirebaseFirestore.DocumentData | undefined): Attempt[] =>
    Array.isArray(data?.attempts) ? data.attempts : [];

  const earlier = await adminDb.runTransaction(async (tx) => {
    const [grant, saved] = await tx.getAll(grantRef, ref);
    // Relu ici : une clé coupée pendant l'appel n'envoie plus rien.
    const data = grant.data();
    requireSending(data, uid, right, mailbox);
    const now = Date.now();
    const attempts = read(saved.data()).filter((a) => now - a.at.toMillis() < KEPT_MS);
    const live = attempts.filter((a) => a.state !== "refusé");
    const same = live.find((a) => a.print === print);
    if (same) return same.state;
    const recent = live.filter((a) => now - a.at.toMillis() < DAY_MS);
    const open = recent.find((a) => a.state !== "envoyé");
    if (open) return open.state;
    if (recent.length >= perRecipient) {
      throw new ApiError(`Déjà ${perRecipient} envois à ce destinataire en 24 heures`, 429);
    }
    if (pause && recent.some((a) => now - a.at.toMillis() < PAUSE_MS)) {
      throw new ApiError("Un message vient de partir vers ce destinataire", 429);
    }
    const counts = data.today?.day === day ? data.today : { day };
    const count = counts[right] ?? 0;
    if (count >= perDay) throw new ApiError(`Plafond du jour atteint (${perDay})`, 429);
    tx.update(grantRef, { today: { ...counts, [right]: count + 1 } });
    tx.set(ref, {
      userId: uid,
      attempts: [...attempts, { id, print, state: "en_attente", at: Timestamp.now() }],
    });
    return null;
  });
  if (earlier) {
    return earlier === "envoyé"
      ? answer("envoyé", "Ce message était déjà parti : il n'a pas été renvoyé.")
      : answer(earlier as "incertain" | "en_attente");
  }

  const finish = (state: State) =>
    adminDb.runTransaction(async (tx) => {
      const [grant, saved] = await tx.getAll(grantRef, ref);
      const today = grant.data()?.today;
      tx.update(ref, {
        attempts: read(saved.data()).map((a) => (a.id === id ? { ...a, state } : a)),
      });
      if (state === "refusé" && today?.day === day && today[right] > 0) {
        tx.update(grantRef, { today: { ...today, [right]: today[right] - 1 } });
      }
    });
  // Sans cette écriture, l'envoi reste « en attente » : rien ne sera renvoyé.
  const settle = (state: State) =>
    finish(state).catch((error) =>
      console.error("Suivi d'envoi:", error instanceof Error ? error.message : error)
    );

  try {
    const { copied } = await delivery.send({
      name,
      recipient,
      confirm: () => confirmSending({ uid, grantId }, right, mailbox),
    });
    await settle("envoyé");
    return copied
      ? answer("envoyé")
      : answer("envoyé", "Message envoyé, mais sa copie n'a pas pu être rangée dans « Envoyés ».");
  } catch (error) {
    if (error instanceof UncertainSendError) {
      await settle("incertain");
      return answer("incertain");
    }
    await settle("refusé");
    throw error;
  }
}

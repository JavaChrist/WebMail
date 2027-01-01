import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import type { Caller } from "./grants";
import type { Activity } from "./rights";

const KEPT_MS = 90 * 86_400_000;
/** Paramètres qui désignent un élément de WebMail, sans rien dire de son contenu. */
const TARGETS = ["id", "reply_to_email_id", "draft_id", "document_id"];

const entries = (uid: string) =>
  adminDb.collection("connectorLog").doc(uid).collection("entries");

/**
 * Note une action d'un assistant personnel : qui, quoi, quand, avec quel résultat.
 * Ni adresse, ni objet, ni texte. Une panne du journal n'arrête pas l'action.
 */
export async function record(
  { uid, grantId, name, kind }: Caller,
  tool: string,
  args: unknown,
  outcome: string
): Promise<void> {
  if (kind !== "key") return;
  const given = (args ?? {}) as Record<string, unknown>;
  const targets = TARGETS.map((t) => given[t]).filter(
    (v): v is string => typeof v === "string" && /^[\w-]{1,200}$/.test(v)
  );
  try {
    await entries(uid).add({ grantId, name, tool, outcome, targets, at: Timestamp.now() });
    const old = await entries(uid)
      .where("at", "<", Timestamp.fromMillis(Date.now() - KEPT_MS))
      .limit(20)
      .get();
    await Promise.all(old.docs.map((d) => d.ref.delete()));
  } catch (error) {
    console.error("Journal du connecteur:", error instanceof Error ? error.message : error);
  }
}

export async function listActivity(uid: string): Promise<Activity[]> {
  const snap = await entries(uid).orderBy("at", "desc").limit(20).get();
  return snap.docs.map((d) => {
    const { name, tool, outcome, at } = d.data();
    return { id: d.id, name, tool, outcome, at: at.toMillis() };
  });
}

import { adminDb } from "@/config/firebase-admin";
import { migrateSignatures, readDefaults, type Snippet } from "./snippets";

// Sous-collection fermée au navigateur par les règles Firestore, comme les réglages.
export const snippetsOf = (uid: string) =>
  adminDb.collection("userSettings").doc(uid).collection("snippets");
/** Signatures par défaut. Sa présence indique que l'ancien format a été repris. */
export const DEFAULTS = "_defaults";

export async function loadSnippets(uid: string) {
  const ref = snippetsOf(uid);
  const snap = await ref.get();
  const saved = snap.docs.find((d) => d.id === DEFAULTS);
  if (saved) {
    const snippets = snap.docs
      .filter((d) => d.id !== DEFAULTS)
      .map((d) => ({ ...(d.data() as Omit<Snippet, "id">), id: d.id }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return { snippets, defaults: readDefaults(saved.data().accounts) };
  }

  const accounts = await adminDb
    .collection("mailAccounts")
    .where("userId", "==", uid)
    .get();
  const migrated = migrateSignatures(
    accounts.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        displayName: String(data.displayName || data.email || ""),
        signature: String(data.signature ?? ""),
        signatureData: data.signatureData ?? null,
      };
    })
  );
  // Mêmes identifiants à chaque essai : deux onglets ne créent pas de doublon.
  const batch = adminDb.batch();
  for (const { id, ...fields } of migrated.snippets) batch.set(ref.doc(id), fields);
  batch.set(ref.doc(DEFAULTS), { accounts: migrated.defaults });
  await batch.commit();
  return migrated;
}

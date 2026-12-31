import { NextResponse } from "next/server";
import { adminDb } from "@/config/firebase-admin";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import {
  MAX_SNIPPETS,
  migrateSignatures,
  readDefaults,
  readSnippet,
  type Snippet,
} from "@/lib/mail/snippets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sous-collection fermée au navigateur par les règles Firestore, comme les réglages.
const snippetsOf = (uid: string) =>
  adminDb.collection("userSettings").doc(uid).collection("snippets");
/** Signatures par défaut. Sa présence indique que l'ancien format a été repris. */
const DEFAULTS = "_defaults";

async function load(uid: string) {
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

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    return NextResponse.json(await load(uid));
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des signatures");
  }
}

function docId(value: unknown): string {
  if (typeof value !== "string" || !/^[\w-]{1,200}$/.test(value) || value === DEFAULTS) {
    throw new ApiError("Élément introuvable", 404);
  }
  return value;
}

/** Une opération par requête : `save`, `remove` ou `defaults`. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);
    const ref = snippetsOf(uid);

    if (body.save !== undefined) {
      const fields = readSnippet(body.save);
      if (typeof fields === "string") throw new ApiError(fields);
      const id = (body.save as { id?: unknown }).id;
      if (id) {
        const doc = ref.doc(docId(id));
        if (!(await doc.get()).exists) throw new ApiError("Élément introuvable", 404);
        await doc.set(fields);
      } else {
        if ((await ref.count().get()).data().count > MAX_SNIPPETS) {
          throw new ApiError(`${MAX_SNIPPETS} signatures et modèles au maximum`);
        }
        await ref.add(fields);
      }
    } else if (body.remove !== undefined) {
      await ref.doc(docId(body.remove)).delete();
    } else if (body.defaults !== undefined) {
      await ref.doc(DEFAULTS).set({ accounts: readDefaults(body.defaults) });
    } else {
      throw new ApiError("Requête invalide");
    }
    return NextResponse.json(await load(uid));
  } catch (error) {
    return errorResponse(error, "Erreur d'enregistrement des signatures");
  }
}

import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { DEFAULTS, loadSnippets, snippetsOf } from "@/lib/mail/snippetStore";
import { MAX_SNIPPETS, readDefaults, readSnippet } from "@/lib/mail/snippets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    return NextResponse.json(await loadSnippets(uid));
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
    return NextResponse.json(await loadSnippets(uid));
  } catch (error) {
    return errorResponse(error, "Erreur d'enregistrement des signatures");
  }
}

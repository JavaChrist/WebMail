import { NextResponse } from "next/server";
import { adminDb } from "@/config/firebase-admin";
import { errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lus et écrits ici seulement : les règles Firestore ferment cette collection
// au navigateur.
const settingsRef = (uid: string) => adminDb.collection("userSettings").doc(uid);

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const snap = await settingsRef(uid).get();
    return NextResponse.json({
      settings: snap.exists ? mergeSettings(DEFAULT_SETTINGS, snap.data()) : null,
    });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des réglages");
  }
}

/** Reçoit les seuls champs modifiés : un autre appareil garde les siens. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const patch = await readJson(request);
    const ref = settingsRef(uid);
    const settings = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const merged = mergeSettings(
        mergeSettings(DEFAULT_SETTINGS, snap.data()),
        patch
      );
      tx.set(ref, merged);
      return merged;
    });
    return NextResponse.json({ settings });
  } catch (error) {
    return errorResponse(error, "Erreur d'enregistrement des réglages");
  }
}

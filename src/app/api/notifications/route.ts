import { NextResponse } from "next/server";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import { readDevice, removeDevice, saveDevice, sendTest, vapidKeys } from "@/lib/mail/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Abonnement de l'appareil aux notifications ; `endpoint` l'identifie. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const { action, endpoint, subscription, detail } = await readJson(request);
    switch (action) {
      case "status": {
        const device = endpoint ? await readDevice(uid, endpoint) : null;
        return NextResponse.json({
          publicKey: vapidKeys().publicKey,
          subscribed: !!device,
          detail: device?.data.detail !== false,
        });
      }
      case "save":
        await saveDevice(uid, subscription, detail !== false);
        return NextResponse.json({ ok: true });
      case "remove":
        await removeDevice(uid, endpoint);
        return NextResponse.json({ ok: true });
      case "test":
        await sendTest(uid, endpoint);
        return NextResponse.json({ ok: true });
      default:
        throw new ApiError("Requête invalide");
    }
  } catch (error) {
    return errorResponse(error, "Erreur de notification");
  }
}

import { auth } from "@/config/firebase";
import { setBadge } from "@/lib/badge";
import { disablePush } from "@/lib/pushClient";

const PUSH_TIMEOUT_MS = 3000;

/** Déconnecte et arrête d'abord les notifications : l'appareil peut être partagé. */
export async function signOutHere() {
  await Promise.race([
    disablePush().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, PUSH_TIMEOUT_MS)),
  ]);
  await auth.signOut();
  await setBadge(0);
}

import { createECDH, createHash, hkdfSync } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import webpush from "web-push";
import { adminDb } from "@/config/firebase-admin";
import { countsAsUnread } from "@/lib/badge";
import { ApiError } from "./apiAuth";
import { loadServerFolders } from "./imapFolders";
import { insecureMailAllowed } from "./netGuard";
import {
  buildNotices,
  readPushTarget,
  type Arrival,
  type Notice,
  type PushTarget,
} from "./notification";

/** Réservé au serveur : `firestore.rules` en refuse l'accès au navigateur. */
const SUBSCRIPTIONS = "pushSubscriptions";
const MAX_DEVICES = 20;
/** Un appareil éteint plus longtemps ne reçoit pas d'annonces périmées. */
const TTL_SECONDS = 24 * 3600;
const TIMEOUT_MS = 8_000;

let vapid: { publicKey: string; privateKey: string } | undefined;

/**
 * Clés qui identifient WebMail auprès des navigateurs, tirées de `ENCRYPTION_KEY`
 * pour ne pas avoir un secret de plus à gérer. Si elle change, chaque appareil se
 * réabonne à l'ouverture suivante de WebMail.
 */
export function vapidKeys() {
  if (vapid) return vapid;
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new ApiError("Notifications indisponibles : ENCRYPTION_KEY est absente", 503);
  const seed = Buffer.from(hkdfSync("sha256", secret, "", "webmail notifications v1", 32));
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(seed);
  vapid = {
    publicKey: ecdh.getPublicKey("base64url"),
    privateKey: seed.toString("base64url"),
  };
  return vapid;
}

const deviceRef = (endpoint: string) =>
  adminDb
    .collection(SUBSCRIPTIONS)
    .doc(createHash("sha256").update(endpoint).digest("hex"));

function parseTarget(value: unknown): PushTarget {
  const target = readPushTarget(value, insecureMailAllowed());
  if (!target) throw new ApiError("Ce navigateur n'est pas pris en charge pour les notifications");
  return target;
}

/** L'appareil suit le dernier utilisateur qui s'y est abonné. */
export async function saveDevice(uid: string, subscription: unknown, detail: boolean) {
  const { endpoint, keys } = parseTarget(subscription);
  await deviceRef(endpoint).set({
    userId: uid,
    endpoint,
    keys,
    detail,
    updatedAt: Timestamp.now(),
  });
  const mine = await adminDb.collection(SUBSCRIPTIONS).where("userId", "==", uid).get();
  const age = (d: (typeof mine.docs)[number]) => d.data().updatedAt?.toMillis?.() ?? 0;
  const extra = mine.docs.sort((a, b) => age(b) - age(a)).slice(MAX_DEVICES);
  await Promise.all(extra.map((d) => d.ref.delete()));
}

/** Réglage de l'appareil, ou `null` s'il n'est pas abonné pour cet utilisateur. */
export async function readDevice(uid: string, endpoint: unknown) {
  if (typeof endpoint !== "string") throw new ApiError("Requête invalide");
  const ref = deviceRef(endpoint);
  const data = (await ref.get()).data();
  return data?.userId === uid ? { ref, data } : null;
}

export async function removeDevice(uid: string, endpoint: unknown) {
  await (await readDevice(uid, endpoint))?.ref.delete();
}

type DeviceDoc = NonNullable<Awaited<ReturnType<typeof readDevice>>>;

/** Envoie à un appareil ; faux s'il n'est plus abonné (il est alors oublié). */
async function send({ ref, data }: DeviceDoc, notice: Notice): Promise<boolean> {
  const { publicKey, privateKey } = vapidKeys();
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "webmail.javachrist.eu";
  try {
    await webpush.sendNotification(parseTarget(data), JSON.stringify(notice), {
      vapidDetails: { subject: `https://${site}`, publicKey, privateKey },
      TTL: TTL_SECONDS,
      urgency: "high",
      timeout: TIMEOUT_MS,
    });
    return true;
  } catch (error) {
    const status = error instanceof webpush.WebPushError ? error.statusCode : 0;
    if (status === 404 || status === 410) {
      await ref.delete();
      return false;
    }
    throw error;
  }
}

/** Non lus de toutes les boîtes ; absent si le compte échoue, l'annonce part quand même. */
async function countUnread(uid: string): Promise<number | undefined> {
  try {
    const accounts = await adminDb
      .collection("mailAccounts")
      .where("userId", "==", uid)
      .select()
      .get();
    const folders = (await Promise.all(accounts.docs.map((d) => loadServerFolders(d.id)))).flat();
    const counts = await Promise.all(
      folders.filter(countsAsUnread).map((f) =>
        adminDb
          .collection("mailMessages")
          .where("userId", "==", uid)
          .where("primaryFolderId", "==", f.id)
          .where("read", "==", false)
          .count()
          .get()
      )
    );
    return counts.reduce((sum, c) => sum + c.data().count, 0);
  } catch (error) {
    console.error("Non lus non comptés:", describe(error));
    return undefined;
  }
}

export async function sendTest(uid: string, endpoint: unknown) {
  const device = await readDevice(uid, endpoint);
  const sent =
    device &&
    (await send(device, {
      title: "Notifications activées",
      body: "Vos nouveaux emails s'annonceront ici.",
      tag: "test",
      url: "/email",
      unread: await countUnread(uid),
    }).catch((error) => {
      console.error("Essai de notification refusé:", describe(error));
      throw new ApiError("Le service de notification de ce navigateur a refusé l'envoi", 502);
    }));
  if (!sent) throw new ApiError("Cet appareil n'est plus abonné : réactivez les notifications", 410);
}

const describe = (error: unknown) =>
  error instanceof webpush.WebPushError
    ? `${error.statusCode} ${error.body}`.slice(0, 200)
    : error instanceof Error
      ? error.message
      : error;

/** Annonce des messages sur tous les appareils ; un échec n'arrête jamais la relève. */
export async function notifyArrivals(
  account: { id: string; userId: string; displayName: string },
  arrivals: Arrival[]
) {
  if (!arrivals.length) return;
  try {
    const devices = await adminDb
      .collection(SUBSCRIPTIONS)
      .where("userId", "==", account.userId)
      .get();
    if (devices.empty) return;
    const unread = await countUnread(account.userId);
    const results = await Promise.allSettled(
      devices.docs.flatMap((d) => {
        const data = d.data();
        return buildNotices(
          { id: account.id, name: account.displayName },
          arrivals,
          data.detail !== false
        ).map((notice) => send({ ref: d.ref, data }, { ...notice, unread }));
      })
    );
    for (const r of results) {
      if (r.status === "rejected") console.error("Notification non envoyée:", describe(r.reason));
    }
  } catch (error) {
    console.error("Notifications non envoyées:", describe(error));
  }
}

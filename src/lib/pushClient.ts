import { apiFetch, apiJson } from "@/lib/mail/apiClient";

/** Notifications de cet appareil, côté navigateur. */

/** Utilisateur pour qui cet appareil est abonné (relu à chaque ouverture). */
const DEVICE_KEY = "webmail.push";

export type PushSupport =
  /** Le navigateur sait recevoir des notifications. */
  | "ready"
  /** iPhone ou iPad : possible seulement depuis l'écran d'accueil. */
  | "install"
  | "none";

export function pushSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return "ready";
  }
  // Un iPad se présente comme un Mac, mais avec un écran tactile.
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia("(display-mode: standalone)").matches;
  return apple && !installed ? "install" : "none";
}

export interface PushStatus {
  subscribed: boolean;
  detail: boolean;
}

const post = <T>(json: Record<string, unknown>) => apiJson<T>("/api/notifications", json);

const currentSubscription = async () =>
  (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ??
  null;

export async function pushStatus(): Promise<PushStatus> {
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== "granted") {
    return { subscribed: false, detail: true };
  }
  return post<PushStatus>({ action: "status", endpoint: subscription.endpoint });
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  const bytes = a && new Uint8Array(a);
  return !!bytes && bytes.length === b.length && bytes.every((v, i) => v === b[i]);
};

function decodeKey(key: string) {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

async function subscribe(uid: string, detail: boolean) {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) throw new Error("WebMail n'est pas encore prêt, rechargez la page");
  const { publicKey } = await post<{ publicKey: string }>({ action: "status" });
  const applicationServerKey = decodeKey(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
  await post({ action: "save", subscription: subscription.toJSON(), detail });
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ uid, detail }));
  } catch {
    /* stockage indisponible : l'abonnement fonctionne quand même */
  }
}

/** À appeler depuis un clic : le navigateur demande alors l'autorisation. */
export async function enablePush(uid: string, detail: boolean) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Les notifications sont bloquées par votre navigateur"
        : "L'autorisation n'a pas été donnée"
    );
  }
  await subscribe(uid, detail);
}

export async function disablePush() {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* stockage indisponible */
  }
  if (pushSupport() !== "ready") return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  // L'arrêt sur l'appareil suffit : le serveur oubliera l'adresse au prochain envoi.
  await Promise.all([
    subscription.unsubscribe(),
    apiFetch("/api/notifications", {
      json: { action: "remove", endpoint: subscription.endpoint },
    }).catch(() => undefined),
  ]);
}

export async function testPush() {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error("Cet appareil n'est plus abonné");
  await post({ action: "test", endpoint: subscription.endpoint });
}

/**
 * Le navigateur peut renouveler ou oublier un abonnement sans prévenir : à
 * l'ouverture, on le rétablit si l'utilisateur l'avait activé ici.
 */
export async function keepPush(uid: string) {
  if (pushSupport() !== "ready" || Notification.permission !== "granted") return;
  let saved: { uid?: string; detail?: boolean } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "null");
  } catch {
    return;
  }
  if (saved?.uid !== uid) return;
  await navigator.serviceWorker.ready;
  await subscribe(uid, saved.detail !== false);
}

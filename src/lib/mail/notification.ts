/** Contenu des notifications et contrôle des abonnements (sans accès réseau). */

/** Nouveau message à annoncer. */
export interface Arrival {
  id: string;
  sender: string;
  subject: string;
}

/** Ce que reçoit `public/sw.js`. */
export interface Notice {
  title: string;
  body: string;
  /** Une notification de même étiquette remplace la précédente. */
  tag: string;
  url: string;
  messageId?: string;
  /** Non lus de toutes les boîtes, pour la pastille de l'icône. */
  unread?: number;
}

/** Au-delà, une seule notification annonce tout le lot. */
const MAX_SEPARATE = 3;

const clip = (text: string, max: number) => {
  const line = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(line);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : line;
};

/** `detail` faux : ni expéditeur ni objet, pour un écran que d'autres voient. */
export function buildNotices(
  account: { id: string; name: string },
  arrivals: Arrival[],
  detail: boolean
): Notice[] {
  const name = clip(account.name, 60);
  if (arrivals.length > MAX_SEPARATE || (!detail && arrivals.length > 1)) {
    const senders = Array.from(new Set(arrivals.map((a) => clip(a.sender, 40))));
    return [
      {
        title: `${arrivals.length} nouveaux emails`,
        body: detail
          ? `${name} : ${senders.slice(0, 3).join(", ")}${senders.length > 3 ? "…" : ""}`
          : name,
        tag: `account-${account.id}`,
        url: "/email",
      },
    ];
  }
  return arrivals.map((a) => ({
    title: detail ? clip(a.sender, 80) || "Nouvel email" : "Nouvel email",
    body: detail ? `${clip(a.subject, 160) || "(Sans objet)"}\n${name}` : name,
    tag: `message-${a.id}`,
    url: `/email?emailId=${encodeURIComponent(a.id)}`,
    messageId: a.id,
  }));
}

/** Services de notification des navigateurs : le serveur n'écrit à aucun autre. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

const base64Bytes = (value: unknown) =>
  typeof value === "string" && /^[\w-]+$/.test(value)
    ? Buffer.from(value, "base64url").length
    : 0;

/** Abonnement envoyé par le navigateur, ou `null` s'il n'est pas recevable. */
export function readPushTarget(value: unknown, allowLocal = false): PushTarget | null {
  const input = value as Partial<PushTarget> | null | undefined;
  if (!input || typeof input.endpoint !== "string" || input.endpoint.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(input.endpoint);
  } catch {
    return null;
  }
  const local = allowLocal && url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!local && (url.port || !PUSH_HOSTS.some((host) => host.test(url.hostname)))) return null;
  const { p256dh, auth } = input.keys ?? {};
  if (base64Bytes(p256dh) !== 65 || base64Bytes(auth) !== 16) return null;
  return { endpoint: url.href, keys: { p256dh: p256dh!, auth: auth! } };
}

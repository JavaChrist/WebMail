/** Message d'absence : modèle et choix des messages auxquels répondre. */

export interface Away {
  accountId: string;
  enabled: boolean;
  /** Bornes en millisecondes ; `end` à 0 : jusqu'à l'arrêt manuel. */
  start: number;
  end: number;
  subject: string;
  text: string;
  /** Instant d'activation : identifie la période d'absence. */
  since: number;
}

/** Une personne ne reçoit pas deux fois la réponse pendant ce délai. */
export const AWAY_REPEAT_MS = 7 * 86_400_000;

const time = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";

/** Ne garde que des absences bien formées, une par boîte. */
export function readAways(value: unknown): Away[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = new Map<string, Away>();
  for (const v of value.slice(0, 50)) {
    const accountId = text(v?.accountId, 200);
    if (!accountId) continue;
    const body = text(v.text, 5000);
    out.set(accountId, {
      accountId,
      enabled: v.enabled === true && !!body.trim(),
      start: time(v.start),
      end: time(v.end),
      subject: text(v.subject, 200).replace(/[\r\n]+/g, " "),
      text: body,
      since: time(v.since),
    });
  }
  return Array.from(out.values());
}

export type AwayState = "off" | "planned" | "active" | "over";

export function awayState(away: Away | undefined, now: number): AwayState {
  if (!away?.enabled) return "off";
  if (away.end && now >= away.end) return "over";
  return now < away.start ? "planned" : "active";
}

/** En-têtes lus dans un message reçu ; absent = non reconnu comme automatique. */
export type HeaderReader = (name: string) => string;

/**
 * Message envoyé par une machine (lettre d'information, liste, autre réponse
 * automatique, avis de non-remise) : y répondre ne sert à rien ou tourne en
 * boucle (RFC 3834).
 */
export function isAutomatic(header: HeaderReader): boolean {
  const submitted = header("auto-submitted").toLowerCase();
  if (submitted && !submitted.startsWith("no")) return true;
  if (/bulk|junk|list|auto_reply/i.test(header("precedence"))) return true;
  if (/all|oof|autoreply/i.test(header("x-auto-response-suppress"))) return true;
  if (header("return-path").trim() === "<>") return true;
  if (/^yes/i.test(header("x-spam-flag").trim())) return true;
  return [
    "list-id",
    "list-unsubscribe",
    "list-post",
    "x-autoreply",
    "x-autorespond",
    "feedback-id",
  ].some((name) => header(name).trim() !== "");
}

const ROBOT =
  /^(no-?_?reply|do-?_?not-?_?reply|ne-?_?pas-?_?repondre|noreply.*|mailer-daemon|postmaster|bounces?|notifications?|newsletter|news)([+._-].*)?$/i;

interface Received {
  from: { email: string };
  to: { email: string }[];
  cc: { email: string }[];
  automatic: boolean;
  received: Date;
}

/** Faut-il répondre à ce message pendant l'absence `away` ? */
export function deservesReply(away: Away, ownEmail: string, message: Received): boolean {
  const at = message.received.getTime();
  // Un message arrivé avant l'activation n'attend pas de réponse automatique.
  if (awayState(away, at) !== "active" || at < away.since) return false;
  const sender = message.from.email.toLowerCase();
  const own = ownEmail.toLowerCase();
  if (message.automatic || !sender.includes("@") || sender === own) return false;
  if (ROBOT.test(sender.split("@")[0])) return false;
  // Boîte absente des destinataires : copie cachée, liste ou envoi en masse.
  // Tout le domaine est admis, pour les alias.
  const domain = own.slice(own.lastIndexOf("@"));
  return [...message.to, ...message.cc].some((a) => a.email.toLowerCase().endsWith(domain));
}

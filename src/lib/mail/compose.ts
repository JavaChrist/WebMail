import { format } from "date-fns";
import { fr } from "date-fns/locale";
import type { ComposePrefill, MailAddress, MailMessage } from "@/types/mail";
import { sanitizeForEditor } from "./mailHtml";
import { escapeHtml, htmlToPlainText, plainTextToHtml } from "./text";

export type ReplyMode = "reply" | "replyAll" | "forward";

export function addressLabel(a: MailAddress): string {
  if (!a.name) return a.email;
  // Un nom avec une virgule doit être entre guillemets pour être relu.
  const name = /[",;<>]/.test(a.name) ? `"${a.name.replace(/"/g, "")}"` : a.name;
  return `${name} <${a.email}>`;
}

const PREFIX = {
  reply: /^\s*(re|rép|aw)\s*:/i,
  forward: /^\s*(tr|fwd?|wg)\s*:/i,
};

/** Ajoute « Re: » ou « Tr: » une seule fois. */
export function prefixSubject(subject: string, forward: boolean): string {
  const known = forward ? PREFIX.forward : PREFIX.reply;
  return known.test(subject) ? subject : `${forward ? "Tr" : "Re"}: ${subject}`;
}

function uniqueAddresses(list: MailAddress[], exclude: Set<string>) {
  const seen = new Set(exclude);
  return list.filter((a) => {
    const key = a.email.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const join = (list: MailAddress[]) => list.map(addressLabel).join(", ");

/** Destinataires d'une réponse. `self` : adresses de l'utilisateur. */
export function replyRecipients(
  message: MailMessage,
  mode: "reply" | "replyAll",
  self: string[]
): { to: string; cc: string } {
  const own = new Set(self.map((e) => e.trim().toLowerCase()));
  // Répondre à un message qu'on a soi-même envoyé : on écrit à ses destinataires.
  const isMine = own.has(message.from.email.trim().toLowerCase());
  const sender = isMine
    ? message.to
    : message.replyTo?.length
    ? message.replyTo
    : [message.from];
  if (mode === "reply") {
    return { to: join(uniqueAddresses(sender, new Set())), cc: "" };
  }
  const to = uniqueAddresses([...sender, ...message.to], own);
  const taken = new Set([...own, ...to.map((a) => a.email.trim().toLowerCase())]);
  return { to: join(to), cc: join(uniqueAddresses(message.cc ?? [], taken)) };
}

/** Prépare la rédaction d'une réponse ou d'un transfert. */
export function buildReply(
  message: MailMessage,
  mode: ReplyMode,
  self: string[]
): ComposePrefill {
  const forward = mode === "forward";
  const date = format(message.timestamp, "d MMMM yyyy 'à' HH:mm", { locale: fr });
  const text = message.contentText || htmlToPlainText(message.contentHtml ?? "");
  const lines = [
    `------ ${forward ? "Message transféré" : "Message original"} ------`,
    `De : ${addressLabel(message.from)}`,
    `Date : ${date}`,
    ...(forward ? [`À : ${join(message.to)}`] : []),
    `Objet : ${message.subject}`,
  ];
  const header = lines.map(escapeHtml).join("<br>");
  const content =
    forward && message.contentHtml
      ? sanitizeForEditor(message.contentHtml)
      : `<blockquote style="margin:0;padding-left:12px;border-left:2px solid #ccc;">${plainTextToHtml(text)}</blockquote>`;

  const files = (message.attachments ?? []).filter((a) => !a.inline);
  return {
    accountId: message.accountId,
    ...(forward ? { to: "", cc: "" } : replyRecipients(message, mode as "reply" | "replyAll", self)),
    subject: prefixSubject(message.subject, forward),
    body: `<br><br>${header}<br><br>${content}`,
    ...(forward
      ? files.length
        ? { forwardMessageId: message.id, forwardAttachments: files }
        : {}
      : { replyToMessageId: message.id }),
  };
}

/** Rouvre un brouillon enregistré. */
export function buildFromDraft(message: MailMessage): ComposePrefill {
  const files = (message.attachments ?? []).filter((a) => !a.inline);
  // Brouillon venu d'un autre client : ses pièces jointes sont sur le serveur.
  const source =
    message.forwardMessageId ??
    (message.imapUid && files.length ? message.id : undefined);
  return {
    accountId: message.accountId,
    to: join(message.to),
    cc: join(message.cc ?? []),
    bcc: join(message.bcc ?? []),
    subject: message.subject,
    body: sanitizeForEditor(message.contentHtml ?? ""),
    draftMessageId: message.id,
    replyToMessageId: message.replyToMessageId ?? undefined,
    ...(source ? { forwardMessageId: source, forwardAttachments: files } : {}),
  };
}

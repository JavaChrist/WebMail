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

/** Boîte de l'utilisateur. */
export interface OwnMailbox {
  id: string;
  email: string;
}

const keyOf = (email: string) => email.trim().toLowerCase();

/**
 * Destinataires d'une réponse. Seule l'adresse de la boîte qui contient le
 * message compte comme « moi » : l'utilisateur peut s'écrire d'une boîte à l'autre.
 */
export function replyRecipients(
  message: MailMessage,
  mode: "reply" | "replyAll",
  mailboxes: OwnMailbox[]
): { to: string; cc: string } {
  const all = new Set(mailboxes.map((m) => keyOf(m.email)));
  const me = new Set(
    mailboxes.filter((m) => m.id === message.accountId).map((m) => keyOf(m.email))
  );
  const replyTo = message.replyTo ?? [];
  const isMine = me.has(keyOf(message.from.email));
  // Formulaire de contact : envoyé par ma propre adresse, réponse attendue ailleurs.
  const elsewhere = replyTo.some((a) => a.email && !all.has(keyOf(a.email)));
  // Message que j'ai envoyé : on écrit de nouveau à ses destinataires.
  const toRecipients = isMine && !elsewhere;
  const sender = toRecipients
    ? message.to
    : replyTo.length
    ? replyTo
    : [message.from];
  if (mode === "reply") {
    return { to: join(uniqueAddresses(sender, new Set())), cc: "" };
  }
  // Mes autres boîtes ne sont mises en copie que si elles sont l'interlocuteur.
  const main = uniqueAddresses(sender, me);
  const others = uniqueAddresses(
    message.to,
    new Set([...all, ...main.map((a) => keyOf(a.email))])
  );
  const found = [...main, ...others];
  const to = found.length ? found : uniqueAddresses(sender, new Set());
  const taken = new Set([...all, ...to.map((a) => keyOf(a.email))]);
  return { to: join(to), cc: join(uniqueAddresses(message.cc ?? [], taken)) };
}

/** Prépare la rédaction d'une réponse ou d'un transfert. */
export function buildReply(
  message: MailMessage,
  mode: ReplyMode,
  mailboxes: OwnMailbox[],
  /** Reprend le message d'origine dans une réponse (toujours dans un transfert). */
  quoteOriginal = true,
  /** Transfert : joint le message entier au lieu de le reprendre dans le corps. */
  forwardWhole = false
): ComposePrefill {
  const forward = mode === "forward";
  if (forward && forwardWhole) {
    return {
      accountId: message.accountId,
      to: "",
      cc: "",
      subject: prefixSubject(message.subject, true),
      body: "",
      forwardMessageId: message.id,
      forwardWhole: true,
      forwardAttachments: [
        { filename: `${message.subject || "message"}.eml`, contentType: "message/rfc822", size: 0, index: 0 },
      ],
    };
  }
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
    ...(forward ? { to: "", cc: "" } : replyRecipients(message, mode as "reply" | "replyAll", mailboxes)),
    subject: prefixSubject(message.subject, forward),
    // Le repère sépare le texte écrit du message repris : la signature peut
    // ainsi se placer au-dessus, et l'assistant ne touche qu'au texte écrit.
    body:
      forward || quoteOriginal
        ? `<br><br><div data-mail-quote="1" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827">${header}<br><br>${content}</div>`
        : "",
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
    keepBody: true,
    replyToMessageId: message.replyToMessageId ?? undefined,
    ...(source
      ? {
          forwardMessageId: source,
          forwardAttachments: files,
          forwardWhole: !!message.forwardMessageId && !!message.forwardWhole,
        }
      : {}),
  };
}

/** Lien « mailto:a@x.fr?subject=…&body=… » : seuls des champs connus sont repris. */
export function parseMailto(link: string): ComposePrefill {
  const match = /^mailto:([^?]*)\??(.*)$/i.exec(link.trim());
  if (!match) return {};
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  // Pas URLSearchParams : dans un mailto, « + » est un vrai signe plus.
  const fields = new Map(
    match[2].split("&").map((part) => {
      const at = part.indexOf("=");
      return [part.slice(0, at).toLowerCase(), decode(part.slice(at + 1))] as const;
    })
  );
  const line = (value = "") => value.replace(/[\r\n]+/g, " ").trim();
  return {
    to: [line(decode(match[1])), line(fields.get("to"))].filter(Boolean).join(", "),
    cc: line(fields.get("cc")),
    subject: line(fields.get("subject")),
    body: plainTextToHtml(fields.get("body") ?? ""),
  };
}

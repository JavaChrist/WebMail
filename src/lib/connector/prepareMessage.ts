import type { DocumentData } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { buildReply } from "@/lib/mail/compose";
import { loadSnippets } from "@/lib/mail/snippetStore";
import { NO_SIGNATURE } from "@/lib/mail/snippets";
import { plainTextToHtml } from "@/lib/mail/text";
import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "@/lib/settings";
import type { MailMessage } from "@/types/mail";
import { asLocalClock } from "./dates";

interface Mailbox {
  id: string;
  email: string;
  name: string;
}

interface Input {
  mailbox: Mailbox;
  mailboxes: Mailbox[];
  original: { id: string; data: DocumentData } | null;
  replyAll: boolean;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  text: string;
  /** `false` : ne reprend jamais le message d'origine. */
  quote?: boolean;
}

export interface Prepared {
  mailbox: Mailbox;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  html: string;
  replyToId: string | null;
  /** Format et style choisis dans les réglages. */
  style: Settings["mail"];
}

const SEPARATOR = '<br data-mail-sig-sep="1">';

/** Place la signature comme l'éditeur de WebMail (`placeSignature`, qui exige un DOM). */
export function assemble(
  written: string,
  quote: string,
  signature: { id: string; html: string; position: "above" | "below" } | null
): string {
  const box = signature
    ? `<div data-mail-sig="${signature.id}">${signature.html}</div>`
    : "";
  if (!box) return written + quote;
  return quote && signature?.position === "above"
    ? `${written}<br><br>${box}${SEPARATOR}${quote.replace(/^(<br>)+/, "")}`
    : `${written}${quote}${SEPARATOR}${SEPARATOR}${box}`;
}

/** Compose un message avec les réglages de la personne : signature, citation, Cci. */
export async function prepareMessage(uid: string, input: Input): Promise<Prepared> {
  const [saved, { snippets, defaults }] = await Promise.all([
    adminDb.collection("userSettings").doc(uid).get(),
    loadSnippets(uid),
  ]);
  const { mail } = mergeSettings(DEFAULT_SETTINGS, saved.data());
  const { original, mailbox } = input;

  const reply = original
    ? buildReply(
        {
          ...original.data,
          id: original.id,
          from: original.data.from ?? { email: "" },
          to: original.data.to ?? [],
          subject: original.data.subject ?? "",
          timestamp: asLocalClock(original.data.timestamp.toDate()),
        } as MailMessage,
        input.replyAll ? "replyAll" : "reply",
        input.mailboxes,
        mail.quoteOriginal && input.quote !== false
      )
    : {};
  const choice = (defaults[mailbox.id] ?? NO_SIGNATURE)[original ? "reply" : "compose"];
  const signature = snippets.find((s) => s.kind === "signature" && s.id === choice) ?? null;
  return {
    mailbox,
    to: input.to ?? reply.to ?? "",
    cc: input.cc ?? reply.cc ?? "",
    bcc: input.bcc ?? mail.alwaysBcc,
    subject: (input.subject ?? reply.subject ?? "").replace(/[\r\n]+/g, " ").trim(),
    html: assemble(plainTextToHtml(input.text.trim()), reply.body ?? "", signature),
    replyToId: original?.id ?? null,
    style: mail,
  };
}

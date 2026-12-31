import { simpleParser, type AddressObject } from "mailparser";
import type { MailAddress, MailAttachment } from "@/types/mail";
import { isAutomatic } from "./away";
import { makeSnippet } from "./text";

/**
 * Firestore limite un document à ~1 Mio : on borne le HTML et le texte pour
 * que les e-mails volumineux (images en base64…) restent enregistrables.
 */
const HTML_MAX_BYTES = 700_000;
const TEXT_MAX_BYTES = 120_000;
const TRUNCATED = "\n\n[… message tronqué — trop volumineux pour l'aperçu]";

export function clampToBytes(value: string, maxBytes: number): string {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.length <= maxBytes) return value;
  // toString remplace un éventuel caractère coupé en fin de tampon.
  return bytes.subarray(0, maxBytes).toString("utf8").replace(/\uFFFD$/, "") + TRUNCATED;
}

export function clampHtml(html: string): string {
  if (Buffer.byteLength(html, "utf8") <= HTML_MAX_BYTES) return html;
  // Les images intégrées sont presque toujours la cause : on les retire d'abord.
  const light = html.replace(/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, "");
  return clampToBytes(light, HTML_MAX_BYTES);
}

function addressToList(
  value: AddressObject | AddressObject[] | undefined
): MailAddress[] {
  const groups = value ? (Array.isArray(value) ? value : [value]) : [];
  return groups.flatMap((group) =>
    group.value
      .filter((v) => v.address)
      .map((v) =>
        v.name
          ? { email: v.address as string, name: v.name }
          : { email: v.address as string }
      )
  );
}

export interface ParsedMessage {
  messageId?: string;
  references: string[];
  from: MailAddress;
  replyTo: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  subject: string;
  snippet: string;
  contentHtml: string;
  contentText: string;
  date?: Date;
  hasAttachments: boolean;
  attachments: MailAttachment[];
  /** Envoyé par une machine : pas de réponse d'absence. */
  automatic: boolean;
}

/**
 * Analyse un message brut. `source` doit être un Buffer : décoder les octets en
 * UTF-8 avant l'analyse détruit les accents des messages ISO-8859-1 / 8bit.
 */
export async function parseMessage(source: Buffer): Promise<ParsedMessage> {
  const p = await simpleParser(source);
  const text = p.text || "";
  const references = p.references
    ? Array.isArray(p.references)
      ? p.references
      : [p.references]
    : [];
  // `headerLines` garde le texte brut, quel que soit l'en-tête.
  const header = (name: string) => {
    const line = p.headerLines.find((h) => h.key === name)?.line ?? "";
    return line.slice(line.indexOf(":") + 1).trim();
  };
  return {
    messageId: p.messageId,
    automatic: isAutomatic(header),
    references: references.slice(-20),
    from: addressToList(p.from)[0] ?? { email: "" },
    replyTo: addressToList(p.replyTo),
    to: addressToList(p.to),
    cc: addressToList(p.cc),
    subject: p.subject || "",
    snippet: makeSnippet(text),
    contentHtml: clampHtml(p.html || p.textAsHtml || ""),
    contentText: clampToBytes(text, TEXT_MAX_BYTES),
    date: p.date,
    // Les images intégrées au corps (cid) ne comptent pas comme pièces jointes.
    hasAttachments: p.attachments.some((a) => !a.related),
    attachments: p.attachments.map((a, index) => ({
      filename: a.filename || "piece-jointe",
      index,
      contentType: a.contentType || "application/octet-stream",
      size: a.size,
      ...(a.related ? { inline: true } : {}),
    })),
  };
}

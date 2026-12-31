import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { simpleParser } from "mailparser";
import MailComposer from "nodemailer/lib/mail-composer";
import { adminDb } from "@/config/firebase-admin";
import {
  createSmtpTransport,
  loadOwnedAccount,
  withImap,
  type OwnedAccount,
} from "@/lib/mail/accountAccess";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import { MAX_ATTACHMENTS_BYTES, MAX_ATTACHMENTS_MB } from "@/lib/mail/constants";
import { ensureMailbox, loadServerFolders } from "@/lib/mail/imapFolders";
import { extractInlineImages } from "@/lib/mail/inlineImages";
import { fetchMessageSource, isRealMessageId } from "@/lib/mail/messageLocator";
import { clampHtml } from "@/lib/mail/messageParser";
import { describeMailError } from "@/lib/mail/netGuard";
import {
  htmlToPlainText,
  isValidEmail,
  makeSnippet,
  parseAddressList,
} from "@/lib/mail/text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface OutgoingAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  contentDisposition?: "attachment";
}

/** Ces fournisseurs rangent eux-mêmes la copie dans « Envoyés ». */
const AUTO_SAVED = /(^|\.)(gmail|googlemail|office365|outlook)\.com$/i;

function readRecipients(value: unknown, label: string) {
  const list = parseAddressList(typeof value === "string" ? value : "");
  const wrong = list.find((a) => !isValidEmail(a.email));
  if (wrong) throw new ApiError(`Adresse ${label} invalide : ${wrong.email}`);
  return list;
}

function readAttachments(value: unknown): OutgoingAttachment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((a) => a && typeof a.contentBase64 === "string")
    .map((a) => ({
      filename: String(a.filename || "piece-jointe"),
      content: Buffer.from(a.contentBase64, "base64"),
      contentType: String(a.contentType || "application/octet-stream"),
    }));
}

/** En-têtes de conversation. Sans effet si l'original a disparu entre-temps. */
async function threadHeaders(id: unknown, uid: string) {
  if (typeof id !== "string" || !id || id.includes("/")) return null;
  const data = (await adminDb.collection("mailMessages").doc(id).get()).data();
  if (!data || data.userId !== uid || !isRealMessageId(data.messageId ?? "")) {
    return null;
  }
  const inReplyTo = data.messageId as string;
  const previous = Array.isArray(data.references) ? data.references : [];
  return { inReplyTo, references: [...previous, inReplyTo].slice(-20) as string[] };
}

/** Pièces jointes d'un message transféré, relues sur le serveur IMAP. */
async function loadForwarded(
  id: unknown,
  uid: string,
  whole: boolean
): Promise<OutgoingAttachment[]> {
  let source: Buffer;
  try {
    source = await fetchMessageSource(id, uid);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(
        "Pièces jointes du message d'origine introuvables sur le serveur. Retirez-les pour envoyer sans elles.",
        409
      );
    }
    throw error;
  }
  const original = await simpleParser(source);
  if (whole) {
    const name = (original.subject || "message").replace(/[\\/:*?"<>|\r\n]+/g, "-");
    return [
      {
        filename: `${name.slice(0, 120)}.eml`,
        content: source,
        contentType: "message/rfc822",
        contentDisposition: "attachment",
      },
    ];
  }
  return original.attachments
    .filter((a) => !a.related)
    .map((a) => ({
      filename: a.filename || "piece-jointe",
      content: a.content,
      contentType: a.contentType,
    }));
}

interface SentCopy {
  account: OwnedAccount;
  messageId: string;
  raw: Buffer;
  fields: Record<string, unknown>;
}

/** Enregistre la copie envoyée (application puis serveur). Ne lève jamais. */
async function saveSentCopy({ account, messageId, raw, fields }: SentCopy) {
  try {
    const folders = await loadServerFolders(account.id);
    const sent = folders.find((f) => f.folderType === "sent");
    if (!sent) return;
    const now = Timestamp.now();
    const ref = await adminDb.collection("mailMessages").add({
      userId: account.userId,
      accountId: account.id,
      folderIds: [sent.id],
      primaryFolderId: sent.id,
      messageId,
      imapFolderId: null,
      imapUid: null,
      from: { email: account.email, name: account.displayName },
      timestamp: now,
      read: true,
      starred: false,
      flags: [],
      createdAt: now,
      updatedAt: now,
      ...fields,
    });
    // Compte jamais synchronisé : on ne sait pas encore quelle boîte est « Envoyés ».
    const synced = folders.some((f) => f.imapPath);
    if (!synced || AUTO_SAVED.test(account.smtpServer)) return;
    const result = await withImap(account, async (client) =>
      client.append(await ensureMailbox(client, sent, folders), raw, ["\\Seen"])
    );
    if (result && result.uid) {
      await ref.update({ imapFolderId: sent.id, imapUid: result.uid });
    }
  } catch (error) {
    console.warn(
      "Copie du message envoyé non enregistrée:",
      error instanceof Error ? error.message : "inconnue"
    );
  }
}

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);
    const account = await loadOwnedAccount(body.accountId, uid);

    const to = readRecipients(body.to, "« À »");
    const cc = readRecipients(body.cc, "« Cc »");
    const bcc = readRecipients(body.bcc, "« Cci »");
    if (to.length + cc.length + bcc.length === 0) {
      throw new ApiError("Au moins un destinataire est requis");
    }

    const uploaded = readAttachments(body.attachments);
    if (uploaded.reduce((n, a) => n + a.content.length, 0) > MAX_ATTACHMENTS_BYTES) {
      throw new ApiError(
        `Pièces jointes trop volumineuses (${MAX_ATTACHMENTS_MB} Mo au total)`,
        413
      );
    }
    const thread = await threadHeaders(body.replyToMessageId, uid);
    const attachments = [
      ...uploaded,
      ...(body.forwardMessageId
        ? await loadForwarded(body.forwardMessageId, uid, body.forwardWhole === true)
        : []),
    ];

    const written = typeof body.content === "string" ? body.content : "";
    // « html » : sans version texte ; « text » : sans mise en forme.
    const html = body.format === "text" ? "" : written;
    const text = htmlToPlainText(written);
    const inline = extractInlineImages(html, () => `${randomUUID()}@webmail`);
    const subject =
      typeof body.subject === "string" && body.subject.trim()
        ? body.subject.trim()
        : "(sans objet)";
    const messageId = `<${randomUUID()}@${account.email.split("@")[1]}>`;
    const toHeader = (list: { email: string; name?: string }[]) =>
      list.map((a) => ({ name: a.name ?? "", address: a.email }));

    // Un seul message brut, utilisé pour l'envoi ET pour la copie « Envoyés » :
    // même Message-ID, donc pas de doublon à la synchronisation suivante.
    const raw = await new MailComposer({
      messageId,
      date: new Date(),
      from: { name: account.displayName, address: account.email },
      to: toHeader(to),
      cc: toHeader(cc),
      subject,
      ...(body.format === "html" ? {} : { text }),
      ...(html ? { html: inline.html } : {}),
      attachments: [...attachments, ...inline.images],
      ...thread,
    })
      .compile()
      .build();

    const transport = await createSmtpTransport(account);
    try {
      await transport.sendMail({
        envelope: {
          from: account.email,
          to: [...to, ...cc, ...bcc].map((a) => a.email),
        },
        raw,
      });
    } catch (error) {
      throw describeMailError(error, "SMTP");
    } finally {
      transport.close();
    }

    // À partir d'ici le message est parti : plus aucune erreur ne doit remonter,
    // sinon l'utilisateur le renverrait.
    await saveSentCopy({
      account,
      messageId,
      raw,
      fields: {
        to,
        cc,
        bcc,
        subject,
        references: thread?.references ?? [],
        snippet: makeSnippet(text),
        contentHtml: clampHtml(html),
        contentText: html ? "" : text,
        hasAttachments: attachments.length > 0,
        attachments: attachments.map((a, index) => ({
          filename: a.filename,
          contentType: a.contentType,
          size: a.content.length,
          index,
        })),
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Erreur d'envoi");
  }
}

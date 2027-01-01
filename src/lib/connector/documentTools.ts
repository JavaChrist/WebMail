import { z } from "zod";
import { loadOwnedAccount } from "@/lib/mail/accountAccess";
import { ApiError } from "@/lib/mail/apiAuth";
import { sendMail } from "@/lib/mail/sendService";
import { plainTextToHtml } from "@/lib/mail/text";
import { deliver } from "./delivery";
import { isSendable, listDocuments, loadSendable } from "./documents";
import type { ToolSet } from "./toolkit";

const MAX_PER_DAY = 20;
const MAX_PER_RECIPIENT = 2;
const ADDRESS = /^[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/i;
/** Un nom dicté par un appelant ne doit pas pouvoir porter un message ou un lien. */
const PERSON = /^[\p{L}][\p{L} '’-]{0,59}$/u;

/** Envoi de brochures par l'assistant du téléphone : rien de libre, ni fichier, ni texte. */
export const addDocumentTools: ToolSet = (tool, context) => {
  const { uid, mailboxes } = context;

  tool(
    "list_commercial_documents",
    {
      title: "Lister les documents commerciaux",
      description: "Documents que tu peux envoyer à un appelant qui les demande.",
      kind: "read",
      input: {},
    },
    async () => ({
      documents: (await listDocuments(uid))
        .filter(isSendable)
        .map((d) => ({ document_id: d.id, title: d.title })),
    })
  );

  tool(
    "send_commercial_document",
    {
      title: "Envoyer un document commercial",
      description:
        "Envoie un document approuvé à l'appelant qui vient de le demander. Épelle d'abord son adresse et obtiens son accord. Si le résultat est « incertain » ou « en_attente », ne recommence pas.",
      kind: "send",
      input: {
        document_id: z.string().regex(/^\w{1,64}$/).describe("Voir list_commercial_documents"),
        recipient_email: z.string().trim().max(200).describe("Adresse épelée et confirmée"),
        recipient_name: z.string().trim().max(60).optional().describe("Nom de l'appelant"),
        confirmed: z
          .literal(true)
          .describe("L'appelant a demandé ce document et confirmé son adresse"),
      },
    },
    async ({ document_id, recipient_email, recipient_name }) => {
      if (!ADDRESS.test(recipient_email)) throw new ApiError("Adresse invalide : fais-la épeler");
      if (recipient_name && !PERSON.test(recipient_name)) throw new ApiError("Nom invalide");
      const sender = await loadOwnedAccount(mailboxes?.[0], uid);
      const recipient = recipient_email.toLowerCase();
      if (sender.blockedSenders.includes(recipient)) {
        throw new ApiError("Envoi impossible à cette adresse");
      }
      const { document, content } = await loadSendable(uid, document_id);
      const greeting = recipient_name ? `Bonjour ${recipient_name},` : "Bonjour,";
      return deliver(context, {
        right: "documents",
        mailbox: sender.id,
        recipient,
        // Le nom n'y figure pas : l'écrire autrement ne permet pas un second envoi.
        content: [document.id, String(document.version)],
        perDay: MAX_PER_DAY,
        perRecipient: MAX_PER_RECIPIENT,
        pause: true,
        send: (author) =>
          sendMail(
            uid,
            {
              accountId: sender.id,
              to: recipient,
              subject: document.subject,
              content: plainTextToHtml(`${greeting}\n\n${document.message}`),
              attachments: [
                {
                  filename: document.filename,
                  contentType: "application/pdf",
                  contentBase64: content.toString("base64"),
                },
              ],
            },
            author
          ),
      });
    }
  );
};

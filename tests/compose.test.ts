import { describe, expect, it } from "vitest";
import { buildReply, replyRecipients } from "../src/lib/mail/compose";
import type { MailMessage } from "../src/types/mail";

const boxes = [
  { id: "c", email: "contact@moi.fr" },
  { id: "s", email: "support@moi.fr" },
];
const at = (...emails: string[]) => emails.map((email) => ({ email }));
const mail = (accountId: string, from: string, to: string[], extra = {}) =>
  ({
    id: "m", accountId, from: { email: from }, to: at(...to), subject: "Test",
    timestamp: new Date(0), contentText: "", ...extra,
  }) as unknown as MailMessage;

describe("destinataires d'une réponse", () => {
  it("répond à l'expéditeur même si c'est une autre de mes boîtes", () => {
    const m = mail("c", "Support@moi.fr", ["contact@moi.fr"]);
    expect(replyRecipients(m, "reply", boxes).to).toBe("Support@moi.fr");
    expect(replyRecipients(m, "replyAll", boxes)).toEqual({ to: "Support@moi.fr", cc: "" });
    expect(buildReply(m, "reply", boxes).accountId).toBe("c");
  });
  it("depuis « Envoyés », réécrit aux destinataires", () => {
    const m = mail("s", "support@moi.fr", ["contact@moi.fr", "lea@x.fr"]);
    expect(replyRecipients(m, "reply", boxes).to).toBe("contact@moi.fr, lea@x.fr");
    expect(replyRecipients(m, "replyAll", boxes).to).toBe("contact@moi.fr, lea@x.fr");
  });
  it("répondre à tous garde les autres et retire mes boîtes", () => {
    const m = mail("c", "lea@x.fr", ["contact@moi.fr", "bob@x.fr"], {
      cc: at("support@moi.fr", "zoe@x.fr", "bob@x.fr"),
    });
    expect(replyRecipients(m, "replyAll", boxes)).toEqual({ to: "lea@x.fr, bob@x.fr", cc: "zoe@x.fr" });
  });
  it("suit l'adresse de réponse, y compris pour un formulaire de contact", () => {
    const list = mail("c", "robot@x.fr", ["contact@moi.fr"], { replyTo: at("lea@x.fr") });
    expect(replyRecipients(list, "reply", boxes).to).toBe("lea@x.fr");
    const form = mail("c", "contact@moi.fr", ["contact@moi.fr"], { replyTo: at("client@x.fr") });
    expect(replyRecipients(form, "reply", boxes).to).toBe("client@x.fr");
    expect(replyRecipients(form, "replyAll", boxes).to).toBe("client@x.fr");
  });
  it("un message à moi-même garde un destinataire", () => {
    const m = mail("c", "contact@moi.fr", ["contact@moi.fr"]);
    expect(replyRecipients(m, "replyAll", boxes).to).toBe("contact@moi.fr");
  });
  it("peut répondre sans citer le message d'origine", () => {
    const m = mail("c", "lea@x.fr", ["contact@moi.fr"], { contentText: "TEXTE-ORIGINAL" });
    expect(JSON.stringify(buildReply(m, "reply", boxes))).toContain("TEXTE-ORIGINAL");
    expect(JSON.stringify(buildReply(m, "reply", boxes, false))).not.toContain("TEXTE-ORIGINAL");
  });
});

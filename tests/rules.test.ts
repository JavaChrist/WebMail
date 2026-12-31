import { describe, expect, it } from "vitest";
import { buildReply, parseMailto } from "@/lib/mail/compose";
import {
  isSenderEntry,
  listsSender,
  readRules,
  runRules,
  type MailRule,
  type RuleCondition,
  type RuleMessage,
} from "@/lib/mail/rules";
import type { MailMessage } from "@/types/mail";

const message: RuleMessage = {
  from: { email: "Factures@Hebergeur.fr", name: "Service Clients" },
  to: [{ email: "contact@atelier-demo.fr" }],
  cc: [{ email: "compta@atelier-demo.fr" }],
  subject: "Votre facture de janvier",
  text: "Bonjour, elle est disponible.",
  hasAttachments: true,
};
const rule = (over: Partial<MailRule> = {}): MailRule => ({
  id: "r1",
  accountId: "a1",
  name: "Factures",
  enabled: true,
  match: "all",
  conditions: [{ field: "from", op: "contains", value: "HEBERGEUR" }],
  actions: [{ type: "move", folderId: "f1" }],
  next: false,
  ...over,
});
const moved = (rules: MailRule[], account = "a1") => runRules(rules, account, message).target;
const only = (c: RuleCondition) => moved([rule({ conditions: [c] })]) !== null;

describe("règles de tri", () => {
  it("compare sans tenir compte des majuscules", () => {
    expect(only({ field: "from", op: "is", value: "factures@hebergeur.fr" })).toBe(true);
    expect(only({ field: "from", op: "starts", value: "service" })).toBe(true);
    expect(only({ field: "to", op: "contains", value: "compta@" })).toBe(true);
    expect(only({ field: "subject", op: "ends", value: "Janvier" })).toBe(true);
    expect(only({ field: "body", op: "contains", value: "facture" })).toBe(false);
    expect(only({ field: "attachment", op: "is", value: "oui" })).toBe(true);
    expect(only({ field: "attachment", op: "is", value: "non" })).toBe(false);
  });

  it("« ne contient pas » porte sur toutes les adresses", () => {
    expect(only({ field: "to", op: "not", value: "compta@" })).toBe(false);
    expect(only({ field: "to", op: "not", value: "autre@" })).toBe(true);
  });

  it("n'applique jamais une condition vide ni une règle désactivée", () => {
    expect(only({ field: "subject", op: "contains", value: " " })).toBe(false);
    expect(only({ field: "subject", op: "not", value: "" })).toBe(false);
    expect(moved([rule({ conditions: [] })])).toBeNull();
    expect(moved([rule({ enabled: false })])).toBeNull();
    expect(moved([rule()], "a2")).toBeNull();
  });

  it("toutes les conditions, ou au moins une", () => {
    const conditions: RuleCondition[] = [
      { field: "from", op: "contains", value: "hebergeur" },
      { field: "subject", op: "contains", value: "devis" },
    ];
    expect(moved([rule({ conditions })])).toBeNull();
    expect(moved([rule({ conditions, match: "any" })])).toEqual({ folderId: "f1" });
  });

  it("s'arrête à la première règle, sauf si elle laisse passer les suivantes", () => {
    const second = rule({
      id: "r2",
      actions: [{ type: "star", folderId: "" }, { type: "trash", folderId: "" }],
    });
    expect(runRules([rule(), second], "a1", message)).toEqual({
      read: false,
      star: false,
      target: { folderId: "f1" },
    });
    // Un seul rangement possible : le premier demandé.
    expect(runRules([rule({ next: true }), second], "a1", message)).toEqual({
      read: false,
      star: true,
      target: { folderId: "f1" },
    });
  });

  it("écarte ce qui est mal formé", () => {
    expect(readRules("x")).toBeUndefined();
    const [kept, ...rest] =
      readRules([
        { ...rule(), conditions: [{ field: "intrus", op: "is", value: "x" }] },
        { name: "sans boîte" },
        null,
      ]) ?? [];
    expect(rest).toEqual([]);
    expect(kept.enabled).toBe(false);
    expect(readRules([rule()])).toEqual([rule()]);
  });
});

describe("listes d'expéditeurs", () => {
  it("reconnaît une adresse ou son domaine exact", () => {
    expect(listsSender(["a@x.fr"], "A@X.fr")).toBe(true);
    expect(listsSender(["@x.fr"], "b@x.fr")).toBe(true);
    expect(listsSender(["@x.fr"], "b@faux-x.fr")).toBe(false);
    expect(listsSender(["@x.fr"], "b@mail.x.fr")).toBe(false);
    expect(listsSender(["@x.fr"], "")).toBe(false);
    expect(["a@x.fr", "@x.fr"].every(isSenderEntry)).toBe(true);
    expect(["x.fr", "@", "a b@x.fr"].some(isSenderEntry)).toBe(false);
  });
});

describe("rédaction", () => {
  it("lit un lien d'adresse sans en croire le contenu", () => {
    expect(
      parseMailto("mailto:a%40x.fr?subject=Bonjour%20%26%20merci&cc=b+c@x.fr&body=%3Cb%3E1%0A2")
    ).toEqual({
      to: "a@x.fr",
      cc: "b+c@x.fr",
      subject: "Bonjour & merci",
      body: "&lt;b&gt;1<br>2",
    });
    expect(parseMailto("javascript:alert(1)")).toEqual({});
  });

  it("transfère le message entier en pièce jointe", () => {
    const original = { id: "m1", accountId: "a1", subject: "Devis" } as MailMessage;
    expect(buildReply(original, "forward", [], true, true)).toMatchObject({
      subject: "Tr: Devis",
      body: "",
      forwardMessageId: "m1",
      forwardWhole: true,
      forwardAttachments: [{ filename: "Devis.eml" }],
    });
  });
});

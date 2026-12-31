/** Règles de tri : modèle, contrôle et évaluation, partagés client et serveur. */

export const RULE_FIELDS = {
  from: "Expéditeur",
  to: "Destinataire (À, Cc)",
  subject: "Objet",
  body: "Texte du message",
  attachment: "Pièce jointe",
} as const;
export const RULE_OPERATORS = {
  contains: "contient",
  not: "ne contient pas",
  is: "est exactement",
  starts: "commence par",
  ends: "se termine par",
} as const;
export const RULE_ACTIONS = {
  move: "Classer dans",
  trash: "Mettre à la corbeille",
  read: "Marquer comme lu",
  star: "Ajouter aux favoris",
} as const;

export interface RuleCondition {
  field: keyof typeof RULE_FIELDS;
  op: keyof typeof RULE_OPERATORS;
  /** Pour une pièce jointe : « oui » ou « non ». */
  value: string;
}
export interface RuleAction {
  type: keyof typeof RULE_ACTIONS;
  folderId: string;
}
export interface MailRule {
  id: string;
  accountId: string;
  name: string;
  enabled: boolean;
  match: "all" | "any";
  conditions: RuleCondition[];
  actions: RuleAction[];
  /** Vrai : les règles suivantes s'appliquent aussi. */
  next: boolean;
}

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((v) => v && typeof v === "object" && !Array.isArray(v))
    : [];

/** Ne garde que les règles bien formées. Une règle sans condition est inactive. */
export function readRules(value: unknown): MailRule[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return list(value)
    .slice(0, 100)
    .map((r): MailRule => {
      const conditions = list(r.conditions)
        .slice(0, 20)
        .filter((c) => String(c.field) in RULE_FIELDS && String(c.op) in RULE_OPERATORS)
        .map((c) => ({
          field: c.field as RuleCondition["field"],
          op: c.op as RuleCondition["op"],
          value: text(c.value, 500),
        }));
      const actions = list(r.actions)
        .slice(0, 10)
        .filter((a) => String(a.type) in RULE_ACTIONS)
        .map((a) => ({ type: a.type as RuleAction["type"], folderId: text(a.folderId, 200) }));
      return {
        id: text(r.id, 100),
        accountId: text(r.accountId, 200),
        name: text(r.name, 120),
        enabled: r.enabled === true && conditions.length > 0 && actions.length > 0,
        match: r.match === "any" ? "any" : "all",
        conditions,
        actions,
        next: r.next === true,
      };
    })
    .filter((r) => r.id && r.accountId);
}

interface Address {
  email: string;
  name?: string;
}
export interface RuleMessage {
  from: Address;
  to: Address[];
  cc?: Address[];
  subject: string;
  text: string;
  hasAttachments: boolean;
}

const clean = (value: string) => value.normalize("NFC").toLowerCase().trim();

function compare(value: string, op: RuleCondition["op"], wanted: string): boolean {
  switch (op) {
    case "contains":
      return value.includes(wanted);
    case "not":
      return !value.includes(wanted);
    case "is":
      return value === wanted;
    case "starts":
      return value.startsWith(wanted);
    case "ends":
      return value.endsWith(wanted);
  }
}

function meets(message: RuleMessage, { field, op, value }: RuleCondition): boolean {
  if (field === "attachment") return message.hasAttachments === (value !== "non");
  const wanted = clean(value);
  // Une valeur vide conviendrait à tous les messages : elle ne trie rien.
  if (!wanted) return false;
  const addresses =
    field === "from"
      ? [message.from]
      : field === "to"
        ? [...message.to, ...(message.cc ?? [])]
        : null;
  const values = (
    addresses
      ? addresses.flatMap((a) => [a.email, a.name ?? ""]).filter(Boolean)
      : [field === "subject" ? message.subject : message.text]
  ).map(clean);
  // « Ne contient pas » doit être vrai pour toutes les adresses.
  return op === "not"
    ? values.every((v) => compare(v, op, wanted))
    : values.some((v) => compare(v, op, wanted));
}

export function ruleMatches(rule: MailRule, message: RuleMessage): boolean {
  if (!rule.conditions.length) return false;
  return rule.match === "any"
    ? rule.conditions.some((c) => meets(message, c))
    : rule.conditions.every((c) => meets(message, c));
}

export interface RuleOutcome {
  read: boolean;
  star: boolean;
  /** Premier rangement demandé : dossier, ou corbeille de la boîte. */
  target: { folderId: string } | "trash" | null;
}

/** Applique dans l'ordre les règles actives d'une boîte à un message. */
export function runRules(
  rules: MailRule[],
  accountId: string,
  message: RuleMessage
): RuleOutcome {
  const outcome: RuleOutcome = { read: false, star: false, target: null };
  for (const rule of rules) {
    if (!rule.enabled || rule.accountId !== accountId || !ruleMatches(rule, message)) {
      continue;
    }
    for (const { type, folderId } of rule.actions) {
      if (type === "read") outcome.read = true;
      else if (type === "star") outcome.star = true;
      else if (type === "trash") outcome.target ??= "trash";
      else if (folderId) outcome.target ??= { folderId };
    }
    if (!rule.next) break;
  }
  return outcome;
}

/** Vrai si l'adresse est dans la liste, elle-même ou par son domaine (« @exemple.fr »). */
export function listsSender(senders: string[], email: string): boolean {
  const address = email.trim().toLowerCase();
  if (!address) return false;
  const domain = address.slice(address.lastIndexOf("@"));
  return senders.some((s) => {
    const entry = s.trim().toLowerCase();
    return entry === address || entry === domain;
  });
}

/** Adresse complète ou domaine précédé de « @ ». */
export const isSenderEntry = (value: string) =>
  /^[^\s@<>,;"]*@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(value);

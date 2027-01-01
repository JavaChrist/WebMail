/** Droits de Claude et ChatGPT, partagés entre l'écran et le serveur. */
export const RIGHTS = [
  {
    id: "mail",
    label: "Emails",
    detail: "Chercher, lire, ranger et préparer des brouillons",
  },
  {
    id: "calendar",
    label: "Agenda",
    detail: "Consulter, créer, modifier et supprimer des rendez-vous",
  },
  { id: "contacts", label: "Contacts", detail: "Consulter, créer et modifier des fiches" },
] as const;

/**
 * Usages d'un assistant personnel. Un appelant n'est jamais authentifié : la clé
 * du téléphone ne peut donc pas lire d'email, quels que soient les réglages.
 */
export const PROFILES = [
  {
    id: "internal",
    label: "Interne, réservé à vous",
    detail: "Lit sa boîte et prépare des brouillons",
  },
  {
    id: "phone",
    label: "Téléphone, ouvert aux appelants",
    detail: "Aucune lecture d'email, seulement les actions commerciales permises",
  },
] as const;
export type Profile = (typeof PROFILES)[number]["id"];

/** Droits d'un assistant personnel, chacun propre à un usage. */
export const KEY_RIGHTS = [
  {
    id: "mail",
    profile: "internal",
    label: "Lire les emails",
    detail: "Chercher et lire, dans sa boîte seulement",
  },
  {
    id: "drafts",
    profile: "internal",
    label: "Préparer des brouillons",
    detail: "Dans sa boîte ; vous les relisez et les envoyez",
  },
  {
    id: "send",
    profile: "internal",
    label: "Envoyer des emails",
    detail: "À vous, ou en réponse à l'expéditeur d'un email reçu dans sa boîte",
  },
  {
    id: "documents",
    profile: "phone",
    label: "Envoyer un document commercial",
    detail: "Uniquement les documents que vous avez approuvés, à l'adresse donnée par l'appelant",
  },
] as const;

export type Right = (typeof RIGHTS)[number]["id"] | (typeof KEY_RIGHTS)[number]["id"];

/** `oauth` : Claude ou ChatGPT ; `key` : assistant personnel, avec une clé. */
export type ConnectionKind = "oauth" | "key";

export const RIGHT_IDS: Right[] = RIGHTS.map((r) => r.id);

/** Ne garde que les droits de Claude et ChatGPT, ou ceux de l'usage donné. */
export function readRights(value: unknown, profile?: Profile): Right[] {
  const list: unknown[] = Array.isArray(value) ? value : [];
  const known: Right[] = profile
    ? KEY_RIGHTS.filter((r) => r.profile === profile).map((r) => r.id)
    : RIGHT_IDS;
  return known.filter((id) => list.includes(id));
}

export const readProfile = (value: unknown): Profile | undefined =>
  PROFILES.find((p) => p.id === value)?.id;

export interface Access {
  rights: Right[];
  /** Comptes email ouverts à l'assistant ; `null` : tous (Claude et ChatGPT). */
  mailboxes: string[] | null;
  /** Usage d'un assistant personnel ; absent pour Claude, ChatGPT et les anciennes clés. */
  profile?: Profile;
}

/** Assistant connecté, tel que les réglages l'affichent. */
export interface Connection extends Access {
  id: string;
  name: string;
  kind: ConnectionKind;
  createdAt: number;
  lastUsedAt: number | null;
}

/** Action d'un assistant personnel, sans adresse ni contenu. */
export interface Activity {
  id: string;
  name: string;
  tool: string;
  outcome: string;
  at: number;
}

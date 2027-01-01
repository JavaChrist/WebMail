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
 * Droits d'un assistant personnel, qui parle souvent à des tiers. Les emails ne
 * sont ouverts que pour les boîtes cochées ; rien d'autre n'est lisible sans
 * un droit accordé exprès.
 */
export const KEY_RIGHTS = [
  {
    id: "mail",
    label: "Lire les emails",
    detail: "Chercher, lire, ranger et préparer des brouillons, dans ses boîtes",
  },
  {
    id: "send",
    label: "Envoyer des emails",
    detail: "Depuis ses boîtes, 30 par jour au plus, sans relecture",
  },
  {
    id: "booking",
    label: "Prendre des rendez-vous",
    detail: "Voit vos créneaux libres, jamais le contenu de l'agenda",
  },
  {
    id: "calendar",
    label: "Tout l'agenda",
    detail: "Lire, créer, modifier et supprimer tous vos rendez-vous",
  },
  {
    id: "contacts",
    label: "Contacts",
    detail: "Lire les fiches ; les modifier s'il peut écrire à toutes les adresses",
  },
] as const;

export type Right = (typeof RIGHTS)[number]["id"] | (typeof KEY_RIGHTS)[number]["id"];

/** `oauth` : Claude ou ChatGPT ; `key` : assistant personnel, avec une clé. */
export type ConnectionKind = "oauth" | "key";

export const RIGHT_IDS: Right[] = RIGHTS.map((r) => r.id);

/** Ne garde que les droits que ce genre de connexion peut avoir. */
export function readRights(value: unknown, kind: ConnectionKind = "oauth"): Right[] {
  const list: unknown[] = Array.isArray(value) ? value : [];
  const known: Right[] = kind === "key" ? KEY_RIGHTS.map((r) => r.id) : RIGHT_IDS;
  return known.filter((id) => list.includes(id));
}

export interface Access {
  rights: Right[];
  /** Comptes email ouverts à l'assistant ; `null` : tous (Claude et ChatGPT). */
  mailboxes: string[] | null;
  /** Écrire à toutes les adresses, ou seulement à la personne, ses contacts et en réponse. */
  anyRecipient: boolean;
}

/** Assistant connecté, tel que les réglages l'affichent. */
export interface Connection extends Access {
  id: string;
  name: string;
  kind: ConnectionKind;
  createdAt: number;
  lastUsedAt: number | null;
}

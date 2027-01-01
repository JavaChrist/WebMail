/** Droits d'un assistant connecté, partagés entre l'écran et le serveur. */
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

export type Right = (typeof RIGHTS)[number]["id"];

export const RIGHT_IDS: Right[] = RIGHTS.map((r) => r.id);

/** Ne garde que des droits connus. */
export function readRights(value: unknown): Right[] {
  const list: unknown[] = Array.isArray(value) ? value : [];
  return RIGHT_IDS.filter((id) => list.includes(id));
}

/** Assistant connecté, tel que les réglages l'affichent. */
export interface Connection {
  id: string;
  name: string;
  rights: Right[];
  createdAt: number;
  lastUsedAt: number | null;
}

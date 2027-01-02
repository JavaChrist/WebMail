export const contactCategories = {
  personal: { label: "Personnel", color: "#2563eb" },
  professional: { label: "Professionnel", color: "#047857" },
  family: { label: "Famille", color: "#be185d" },
  other: { label: "Autre", color: "#6b7280" },
} as const;

export type ContactCategory = keyof typeof contactCategories;

export interface Contact {
  id?: string;
  userId?: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  entreprise?: string;
  adresse?: string;
  codePostal?: string;
  ville?: string;
  notes?: string;
  /** « AAAA-MM-JJ », « --MM-JJ » sans l'année, ou "" (voir `lib/birthdays`). */
  anniversaire?: string;
  categorie: ContactCategory;
}

import {
  contactCategories,
  type Contact,
  type ContactCategory,
} from "@/types/contact";
import { contactName } from "./contacts";
import type { Settings } from "./settings";

type NameFormat = Settings["contacts"]["nameFormat"];

/** Ce que montre la liste : tout, les personnes, les envois automatiques, ou une catégorie. */
export type ContactView = "all" | "people" | "automatic" | ContactCategory;

export const CONTACT_SORTS = {
  name: "Nom",
  site: "Site de l'adresse",
  company: "Entreprise",
  city: "Ville",
  category: "Catégorie",
} as const;
export type ContactSort = keyof typeof CONTACT_SORTS;

/** Une ligne de la liste : les fiches qui portent le même nom. */
export interface ContactEntry {
  key: string;
  name: string;
  /** Intertitre du classement : lettre, site, entreprise, ville ou catégorie. */
  section: string;
  contacts: Contact[];
}

const AUTOMATIC_NAME =
  /(no|not|ne|nepas|pas)[-_.]?(reply|response|reponse|repondre)|acct_|^(news|newsletters?|notify|alerts?|mailer|mailing|marketing|promo(tion)?s?|offers?|offres?|invoice|receipts?|bounces?)([-_.+\d]|$)|(^|[-_.])(notifications?|updates?|confirmation|tracking|messages?)([-_.+\d]|$)/;
const AUTOMATIC_DOMAIN =
  /^(news|newsletters?|notice|notifications?|notify|promo|offers?|deals|marketing|mkt|mc|e?mail|e|reply|communication|information|noreply|satisfaction|send|accounts?|actus?|auto|automail)\.[^.]+\.[^.]+|(^|\.)(facebookmail\.com|privaterelay\.appleid\.com|noreply\.github\.com|shopifyemail\.com|substack\.com|shipup\.co)$/;

/**
 * Vrai pour une adresse d'envoi automatique (newsletter, notification, facture),
 * d'après sa forme. Une fiche classée ou avec un téléphone n'en est jamais une :
 * il suffit de lui donner une catégorie pour corriger une erreur.
 */
export function isAutomatic({ email, telephone, categorie }: Contact): boolean {
  if (telephone || categorie !== "other") return false;
  const [local, domain = ""] = email.trim().toLowerCase().split("@");
  return AUTOMATIC_NAME.test(local) || AUTOMATIC_DOMAIN.test(domain);
}

export function inView(contact: Contact, view: ContactView): boolean {
  switch (view) {
    case "all":
      return true;
    case "people":
      return !isAutomatic(contact);
    case "automatic":
      return isAutomatic(contact);
    default:
      return contact.categorie === view;
  }
}

/** Sans accents ni majuscules, pour comparer et chercher. */
const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Nom affiché ; un nom sans lettre ni chiffre (« . ») laisse place à l'adresse. */
export function displayName(contact: Contact, format: NameFormat): string {
  const name = contactName(contact, format).trim();
  return /[\p{L}\p{N}]/u.test(name)
    ? name
    : contact.entreprise || contact.email || contact.telephone || name || "Sans nom";
}

/** « Camille Roussel » → « CR ». */
export function initials(name: string): string {
  const [first = "?", second] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (second ? first[0] + second[0] : first.slice(0, 2)).toUpperCase();
}

export function matchesSearch(contact: Contact, search: string): boolean {
  const text = fold(
    [
      contact.prenom,
      contact.nom,
      contact.email,
      contact.telephone,
      contact.entreprise,
      contact.ville,
      contact.notes,
    ].join(" ")
  );
  return fold(search).split(/\s+/).every((word) => text.includes(word));
}

/** « promo@mail.boutique.fr » → « boutique.fr », pour réunir une même enseigne. */
export function siteOf(email: string): string {
  const labels = (email.split("@")[1] ?? "").trim().toLowerCase().split(".");
  const secondLevel = /^(co|com|org|net|ac|edu|gouv|asso)$/.test(labels.at(-2) ?? "");
  return labels.slice(secondLevel ? -3 : -2).join(".");
}

/** Intertitre d'une fiche ; `last` pour ce qui reste en fin de liste dans les deux sens. */
function sectionOf(
  contact: Contact,
  name: string,
  sort: ContactSort
): { section: string; last: boolean } {
  const orElse = (value: string | undefined, missing: string) => {
    const section = value?.trim();
    return section ? { section, last: false } : { section: missing, last: true };
  };
  switch (sort) {
    case "site":
      return orElse(siteOf(contact.email), "Sans adresse email");
    case "company":
      return orElse(contact.entreprise, "Sans entreprise");
    case "city":
      return orElse(contact.ville, "Sans ville");
    case "category":
      return orElse(
        contact.categorie === "other" ? "" : contactCategories[contact.categorie]?.label,
        contactCategories.other.label
      );
    default: {
      const first = fold(name).match(/[\p{L}\p{N}]/u)?.[0] ?? "";
      return orElse(/[a-z]/.test(first) ? first.toUpperCase() : "", "#");
    }
  }
}

/**
 * Lignes de la liste, classées. Dans un même intertitre, les fiches de même nom
 * n'en font qu'une.
 */
export function toEntries(
  contacts: Contact[],
  format: NameFormat,
  sort: ContactSort = "name",
  descending = false
): ContactEntry[] {
  const entries = new Map<string, ContactEntry & { last: boolean }>();
  for (const contact of contacts) {
    const name = displayName(contact, format);
    const { section, last } = sectionOf(contact, name, sort);
    const key = `${fold(section)}|${fold(name)}`;
    const entry = entries.get(key);
    if (entry) entry.contacts.push(contact);
    else entries.set(key, { key, name, section, last, contacts: [contact] });
  }
  const { compare } = new Intl.Collator("fr", { ignorePunctuation: true, numeric: true });
  const way = descending ? -1 : 1;
  return [...entries.values()].sort(
    (a, b) =>
      Number(a.last) - Number(b.last) ||
      way * compare(a.section, b.section) ||
      // Le sens porte sur les noms seulement quand on classe par nom.
      (sort === "name" ? way : 1) * compare(a.name, b.name)
  );
}

/** Teintes assez foncées pour un texte blanc. */
const COLORS = [
  "#1D64C8", "#0F766E", "#A16207", "#C2410C", "#7C3AED",
  "#BE185D", "#4D7C0F", "#0E7490", "#B91C1C", "#4338CA",
];

/** Couleur d'un nom, toujours la même. */
export function nameColor(name: string): string {
  let sum = 0;
  for (const char of fold(name)) sum = (sum * 31 + char.codePointAt(0)!) % 100_003;
  return COLORS[sum % COLORS.length];
}

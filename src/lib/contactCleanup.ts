import type { Contact } from "@/types/contact";
import { isAutomatic, siteOf } from "./contactBook";

/** Lots proposés par le ménage. Ce qui n'est dans aucun lot est gardé. */
export interface CleanupLots {
  automatic: Contact[];
  duplicates: Contact[];
  services: Contact[];
  unknown: Contact[];
  kept: Contact[];
}

const ROLE =
  /^(info|infos|contact|hello|hey|hi|bonjour|support|team|equipe|services?|clients?|customer|sales|commercial|admin|assistance|sav|help|aide|welcome|accounts?|billing|factur(e|es|ation)|compta(bilite)?|security|feedback|store|shop|boutique|community|events|press|training|learn|academy|formation|reservation|candidature|recrutement|website|post)([-_.+\d]|$)/;
const SERVICE_DOMAIN =
  /^(services?|support|serviceclients|servicesclients|service-client|shop|store|apps)\.[^.]+\.[^.]+/;

const emailOf = (contact: Contact) => contact.email.trim().toLowerCase();

/** Adresse d'une enseigne ou d'un service, pas d'une personne. */
function isService(contact: Contact): boolean {
  const email = emailOf(contact);
  const [local, domain] = email.split("@");
  if (!domain) return false;
  return (
    ROLE.test(local) || SERVICE_DOMAIN.test(domain) || local === siteOf(email).split(".")[0]
  );
}

/** Une fiche classée ou complétée à la main n'est jamais proposée. */
const isCurated = (c: Contact) =>
  c.categorie !== "other" ||
  [c.telephone, c.entreprise, c.adresse, c.codePostal, c.ville, c.notes, c.anniversaire].some((v) => v?.trim());

/** Répartit le carnet ; `written` : adresses, en minuscules, à qui l'utilisateur a écrit. */
export function cleanupLots(contacts: Contact[], written: ReadonlySet<string>): CleanupLots {
  const lots: CleanupLots = {
    automatic: [],
    duplicates: [],
    services: [],
    unknown: [],
    kept: [],
  };
  // Les fiches complétées d'abord : entre deux doublons, c'est elles qu'on garde.
  const ordered = [...contacts].sort((a, b) => Number(isCurated(b)) - Number(isCurated(a)));
  const seen = new Set<string>();
  for (const contact of ordered) {
    const email = emailOf(contact);
    const repeated = email !== "" && seen.has(email);
    seen.add(email);
    if (isCurated(contact)) lots.kept.push(contact);
    else if (repeated) lots.duplicates.push(contact);
    else if (written.has(email)) lots.kept.push(contact);
    else if (isAutomatic(contact)) lots.automatic.push(contact);
    else if (isService(contact)) lots.services.push(contact);
    else lots.unknown.push(contact);
  }
  return lots;
}

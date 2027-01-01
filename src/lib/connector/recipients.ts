import { ApiError } from "@/lib/mail/apiAuth";
import { isValidEmail } from "@/lib/mail/text";
import { includesAll, normalize } from "./toolkit";

export interface KnownPerson {
  name: string;
  email: string;
}

const MYSELF = ["moi", "me", "proprietaire"];

/**
 * Adresse d'un destinataire désigné par son nom ou son adresse. Les refus ne
 * disent rien du carnet : un appelant ne peut pas s'en servir pour le fouiller.
 */
export function resolveRecipient(
  wanted: string,
  known: KnownPerson[],
  mailboxes: { email: string }[],
  anyone = false
): string {
  const text = normalize(wanted).trim();
  if (MYSELF.includes(text) && mailboxes[0]) return mailboxes[0].email;
  if (text.includes("@")) {
    const found = [...mailboxes, ...known].find((p) => p.email.trim().toLowerCase() === text);
    if (found) return found.email.trim();
    if (anyone && isValidEmail(text)) return text;
  } else if (text) {
    const named = known.filter((p) => includesAll(text, [p.name]));
    const exact = named.filter((p) => normalize(p.name).trim() === text);
    const emails = new Set((exact.length ? exact : named).map((p) => p.email.trim().toLowerCase()));
    if (emails.size === 1) return Array.from(emails)[0];
  }
  if (anyone) throw new ApiError(`Adresse ou contact introuvable : « ${wanted} »`);
  throw new ApiError(
    `Envoi impossible à « ${wanted} » : seuls la personne (« moi ») et ses contacts enregistrés, désignés par leur nom complet ou leur adresse exacte, peuvent recevoir un email`
  );
}

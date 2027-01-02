import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { fr } from "date-fns/locale";
import type { Contact } from "@/types/contact";

/** Un anniversaire s'écrit « AAAA-MM-JJ », ou « --MM-JJ » sans l'année. */
const SHAPE = /^(\d{4}|--)-?(\d{2})-?(\d{2})(?!\d)/;
/** Avant, l'année en est une de remplissage : 1604 chez Apple. */
const FIRST_YEAR = 1800;

export interface BirthdayParts {
  year: number | null;
  month: number;
  day: number;
}

/** Jours d'un mois (1 à 12) ; sans année, février en compte 29. */
export const daysInMonth = (month: number, year: number | null) =>
  new Date(year ?? 2000, month, 0).getDate();

/** Lit une date saisie ou importée ; `null` si elle n'existe pas. */
export function readBirthday(text = ""): BirthdayParts | null {
  const match = SHAPE.exec(text.trim());
  if (!match) return null;
  const known = match[1] !== "--" && Number(match[1]) >= FIRST_YEAR;
  const year = known ? Number(match[1]) : null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(month, year)) return null;
  return { year, month, day };
}

export function writeBirthday({ year, month, day }: BirthdayParts): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${year ?? "-"}-${two(month)}-${two(day)}`;
}

/** « 12 avril 1985 », ou « 12 avril » sans l'année. */
export function birthdayLabel(text?: string): string {
  const parts = readBirthday(text);
  if (!parts) return "";
  const { year, month, day } = parts;
  return format(new Date(year ?? 2000, month - 1, day), year ? "d MMMM yyyy" : "d MMMM", {
    locale: fr,
  });
}

export interface NextBirthday {
  contact: Contact;
  date: Date;
  /** Jours restants ; 0 le jour même. */
  inDays: number;
  /** Âge fêté, si l'année est connue. */
  age: number | null;
}

export const BIRTHDAY_WEEKS = 12;

/** Anniversaires des prochaines semaines, du plus proche au plus lointain. */
export function nextBirthdays(contacts: Contact[], now: Date): NextBirthday[] {
  const today = startOfDay(now);
  return contacts
    .flatMap((contact) => {
      const parts = readBirthday(contact.anniversaire);
      if (!parts) return [];
      // Né un 29 février : fêté le 28 les autres années.
      const inYear = (year: number) =>
        new Date(year, parts.month - 1, Math.min(parts.day, daysInMonth(parts.month, year)));
      let date = inYear(today.getFullYear());
      if (date < today) date = inYear(today.getFullYear() + 1);
      const age = parts.year === null ? null : date.getFullYear() - parts.year;
      return [{ contact, date, inDays: differenceInCalendarDays(date, today), age }];
    })
    .filter(({ inDays }) => inDays <= BIRTHDAY_WEEKS * 7)
    .sort((a, b) => a.inDays - b.inDays);
}

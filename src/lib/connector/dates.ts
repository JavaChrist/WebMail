import { ApiError } from "@/lib/mail/apiAuth";

/** Les serveurs sont à l'heure UTC ; les dates échangées sont à l'heure de Paris. */
export const TIME_ZONE = "Europe/Paris";

const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Heure de Paris, lue comme si elle était en UTC. */
function wallClock(date: Date): number {
  const p = Object.fromEntries(FORMAT.formatToParts(date).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

const offsetOf = (date: Date) => wallClock(date) - Math.floor(date.getTime() / 1000) * 1000;

/** « 2027-01-04T09:00:00+01:00 » */
export function toParis(date: Date): string {
  const minutes = offsetOf(date) / 60_000;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    new Date(wallClock(date)).toISOString().slice(0, 19) +
    `+${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
  );
}

/** Date dont les champs locaux du serveur affichent l'heure de Paris. */
export function asLocalClock(date: Date): Date {
  return new Date(new Date(wallClock(date)).toISOString().slice(0, 19));
}

/**
 * Date ISO ; sans fuseau, à l'heure de Paris. Une date seule vaut le début du
 * jour, ou sa fin avec `endOfDay`.
 */
export function parseDate(value: string, label: string, endOfDay = false): Date {
  const text = value.trim();
  const match =
    /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(text);
  const invalid = new ApiError(`${label} : date invalide, format attendu 2027-01-31T14:30`);
  if (!match) throw invalid;
  const [, day, time = endOfDay ? "23:59:59" : "00:00", zone] = match;
  const wall = new Date(`${day}T${time.length === 5 ? `${time}:00` : time}Z`);
  // « 31 février » serait reporté au mois suivant.
  if (Number.isNaN(wall.getTime()) || wall.toISOString().slice(0, 10) !== day) throw invalid;
  if (zone) {
    const date = new Date(text.replace(" ", "T"));
    if (Number.isNaN(date.getTime())) throw invalid;
    return date;
  }
  // Deux passes : le décalage dépend de l'instant, qui dépend du décalage.
  const guess = new Date(wall.getTime() - offsetOf(wall));
  return new Date(wall.getTime() - offsetOf(guess));
}

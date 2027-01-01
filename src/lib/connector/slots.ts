import { parseDate, toParis } from "./dates";

export interface Span {
  start: Date;
  end: Date;
}

export interface Hours {
  dayStart: number;
  dayEnd: number;
  /** 0 = dimanche. */
  workDays: readonly number[];
}

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Plages libres d'au moins `minutes`, jours et heures de travail seulement. */
export function freeSpans(
  busy: Span[],
  { start, end }: Span,
  { dayStart, dayEnd, workDays }: Hours,
  minutes: number
): Span[] {
  const sorted = [...busy].sort((a, b) => a.start.getTime() - b.start.getTime());
  const free: Span[] = [];
  const last = toParis(end).slice(0, 10);
  // Les jours se comptent en UTC : un changement d'heure ne les décale pas.
  let noon = Date.parse(`${toParis(start).slice(0, 10)}T12:00:00Z`);
  for (; new Date(noon).toISOString().slice(0, 10) <= last; noon += DAY_MS) {
    if (!workDays.includes(new Date(noon).getUTCDay())) continue;
    const day = new Date(noon).toISOString().slice(0, 10);
    const opens = parseDate(`${day}T${pad(dayStart)}:00`, "start");
    const closes =
      dayEnd >= 24 ? parseDate(day, "end", true) : parseDate(`${day}T${pad(dayEnd)}:00`, "end");
    let from = Math.max(opens.getTime(), start.getTime());
    const until = Math.min(closes.getTime(), end.getTime());
    const add = (to: number) => {
      if (to - from >= minutes * 60_000) free.push({ start: new Date(from), end: new Date(to) });
    };
    for (const event of sorted) {
      if (event.end.getTime() <= from || event.start.getTime() >= until) continue;
      add(event.start.getTime());
      from = Math.max(from, event.end.getTime());
    }
    add(until);
  }
  return free;
}

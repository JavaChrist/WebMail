import type { MailMessage } from "@/types/mail";

export const LIST_FILTERS = [
  { id: "all", label: "Tous", test: () => true },
  { id: "unread", label: "Non lus", test: (m: MailMessage) => !m.read },
  { id: "starred", label: "Favoris", test: (m: MailMessage) => m.starred },
  { id: "files", label: "Pièces jointes", test: (m: MailMessage) => m.hasAttachments },
] as const;
export type ListFilter = (typeof LIST_FILTERS)[number]["id"];

/** `kept` : messages ouverts depuis ce filtre, qui restent en place une fois lus. */
export function filterMessages(
  messages: MailMessage[],
  filter: ListFilter,
  kept: ReadonlySet<string>
): MailMessage[] {
  const { test } = LIST_FILTERS.find((f) => f.id === filter)!;
  return messages.filter((m) => test(m) || kept.has(m.id));
}

/** Message au-dessus (-1) ou au-dessous (1) dans la liste, hors brouillons. */
export function neighbour(
  list: MailMessage[],
  id: string | undefined,
  step: -1 | 1
): MailMessage | undefined {
  const from = list.findIndex((m) => m.id === id);
  if (from < 0) return undefined;
  for (let i = from + step; i >= 0 && i < list.length; i += step) {
    if (!list[i].isDraft) return list[i];
  }
  return undefined;
}

import type { MailMessage, MailSummary, SummaryLength } from "@/types/mail";
import { listsSender } from "./rules";

/** Nombre de messages récents résumés d'office, et maximum par demande. */
export const MAX_SUMMARIES = 10;
/** En dessous, l'aperçu en dit autant que le résumé. */
const SHORT_TEXT = 200;

export const SUMMARY_LENGTHS: { value: SummaryLength; label: string; sentences: number }[] = [
  { value: "short", label: "Bref (une phrase)", sentences: 1 },
  { value: "standard", label: "Standard (jusqu'à 3 phrases)", sentences: 3 },
  { value: "detailed", label: "Détaillé (jusqu'à 5 phrases)", sentences: 5 },
];

export const readLength = (value: unknown): SummaryLength =>
  SUMMARY_LENGTHS.find((l) => l.value === value)?.value ?? "short";

export const worthSummary = (text: string) => text.trim().length >= SHORT_TEXT;

export const isUpToDate = (summary: MailSummary, length: SummaryLength, lang: string) =>
  summary.length === length && summary.lang === lang;

/** Parmi les messages les plus récents, ceux qu'il reste à résumer. */
export function pendingSummaries(
  messages: MailMessage[],
  { length, lang, excluded }: { length: SummaryLength; lang: string; excluded: string[] }
): MailMessage[] {
  return messages
    .slice(0, MAX_SUMMARIES)
    .filter(
      (m) =>
        !m.isDraft &&
        !listsSender(excluded, m.from.email) &&
        !(m.summary && isUpToDate(m.summary, length, lang))
    );
}

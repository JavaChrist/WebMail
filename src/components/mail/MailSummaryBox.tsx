"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { isUpToDate } from "@/lib/mail/summary";
import type { MailMessage } from "@/types/mail";

/** Résumé du message ouvert, ou bouton pour le demander. */
export default function MailSummaryBox({ message }: { message: MailMessage }) {
  const { summarize, summarizing } = useMail();
  const { summaryLength, targetLang } = useSettings().settings.ai;
  const { summary } = message;
  const busy = summarizing === message.id;
  const ask = (label: string, className: string) => (
    <button
      type="button"
      disabled={!!summarizing}
      onClick={() => summarize(message)}
      className={`${className} disabled:opacity-60`}
    >
      {busy ? (
        <Loader2 size={16} className="flex-none animate-spin text-accent-text" />
      ) : (
        <Sparkles size={16} className="flex-none text-accent-text" />
      )}
      {busy ? "Résumé en cours…" : label}
    </button>
  );

  if (!summary) {
    return ask(
      "Résumer",
      "flex min-h-[38px] items-center gap-2 self-start rounded-[10px] border px-3.5 text-[13px] font-medium hover:bg-subtle"
    );
  }
  return (
    <section
      aria-label="Résumé"
      className="w-full max-w-[796px] rounded-[10px] bg-accent-soft px-3.5 py-3"
    >
      <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-x-3 text-[13px]">
        <h2 className="flex items-center gap-2 font-semibold">
          <Sparkles size={16} className="flex-none text-accent-text" />
          Résumé par l&apos;assistant IA
        </h2>
        {!isUpToDate(summary, summaryLength, targetLang) &&
          ask("Refaire selon mes réglages", "flex items-center gap-1.5 font-medium text-accent-text hover:underline")}
      </div>
      <p className="mt-1 text-sm leading-relaxed [overflow-wrap:anywhere]">{summary.text}</p>
    </section>
  );
}

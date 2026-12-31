"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/mail/apiClient";
import { pendingSummaries } from "@/lib/mail/summary";
import type { Settings } from "@/lib/settings";
import type { MailMessage, MailSummary } from "@/types/mail";

type Options = {
  settings: Settings["ai"];
  /** Boîte de réception affichée ; vide ailleurs. */
  inbox: MailMessage[];
  onSummary: (id: string, summary: MailSummary) => void;
  onError: (error: unknown, fallback: string) => void;
};

/** Résumés demandés d'un clic, et résumés d'office si le réglage est activé. */
export function useSummaries({ settings, inbox, onSummary, onError }: Options) {
  const { enabled, summaryAuto, summaryLength: length, targetLang: lang } = settings;
  const { summaryExcluded: excluded } = settings;
  const [summarizing, setSummarizing] = useState<string | null>(null);
  /** Déjà demandés d'office : ni message court ni échec ne sont redemandés en boucle. */
  const asked = useRef(new Set<string>());

  const request = useCallback(
    async (messageIds: string[], auto: boolean) => {
      const { summaries } = await apiJson<{ summaries: Record<string, MailSummary> }>(
        "/api/mail/summary",
        { messageIds, length, lang, auto }
      );
      Object.entries(summaries).forEach(([id, summary]) => onSummary(id, summary));
    },
    [length, lang, onSummary]
  );

  const summarize = useCallback(
    async (message: MailMessage) => {
      setSummarizing(message.id);
      try {
        await request([message.id], false);
      } catch (error) {
        onError(error, "Le résumé a échoué");
      } finally {
        setSummarizing((id) => (id === message.id ? null : id));
      }
    },
    [request, onError]
  );

  useEffect(() => {
    if (!enabled || !summaryAuto) return;
    const key = (m: MailMessage) => `${m.id} ${length} ${lang}`;
    const list = pendingSummaries(inbox, { length, lang, excluded }).filter(
      (m) => !asked.current.has(key(m))
    );
    if (!list.length) return;
    list.forEach((m) => asked.current.add(key(m)));
    request(list.map((m) => m.id), true).catch((error) =>
      onError(error, "Les résumés automatiques ont échoué")
    );
  }, [enabled, summaryAuto, inbox, length, lang, excluded, request, onError]);

  return { summarize, summarizing };
}

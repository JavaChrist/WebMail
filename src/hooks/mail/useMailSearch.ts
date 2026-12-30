"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { MailMessage } from "@/types/mail";
import { listRecentMessages } from "@/lib/mail/messageService";
import { applyPatch, type MessagePatch } from "./useMailMessages";

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;
const MAX_RESULTS = 100;
/** Messages récents parcourus par la recherche. */
export const SEARCH_DEPTH = 500;

/** Minuscules sans accents : « facture reçue » se trouve en tapant « recue ». */
function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function haystack(m: MailMessage): string {
  return normalize(
    [
      m.subject,
      m.from.email,
      m.from.name ?? "",
      ...m.to.map((x) => `${x.email} ${x.name ?? ""}`),
      m.contentText || m.snippet || "",
    ].join(" ")
  );
}

/**
 * Recherche dans tous les comptes. Les derniers messages sont chargés une fois,
 * puis filtrés côté client (Firestore n'a pas de recherche plein texte).
 */
export function useMailSearch(term: string) {
  const [debounced, setDebounced] = useState(term);
  const [dataset, setDataset] = useState<MailMessage[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(term), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [term]);

  const active = debounced.trim().length >= MIN_CHARS;

  useEffect(() => {
    if (!active || dataset !== null) return;
    let cancelled = false;
    setLoading(true);
    listRecentMessages(SEARCH_DEPTH)
      .then((list) => {
        if (!cancelled) setDataset(list);
      })
      .catch((error) => console.error("Erreur de recherche:", error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, dataset]);

  const refresh = useCallback(() => setDataset(null), []);
  const patch = useCallback((ids: Set<string>, value: MessagePatch) => {
    setDataset((prev) => prev && applyPatch(prev, ids, value));
  }, []);

  const index = useMemo(
    () => (dataset ?? []).map((message) => ({ message, text: haystack(message) })),
    [dataset]
  );
  const results = useMemo(() => {
    if (!active) return [];
    const words = normalize(debounced).split(/\s+/).filter(Boolean);
    return index
      .filter(({ text }) => words.every((w) => text.includes(w)))
      .slice(0, MAX_RESULTS)
      .map(({ message }) => message);
  }, [active, index, debounced]);

  return { active, results, loading, refresh, patch };
}

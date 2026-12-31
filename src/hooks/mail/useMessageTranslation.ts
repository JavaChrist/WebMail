"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/mail/apiClient";
import {
  applyTranslation,
  collectPassages,
  splitPassage,
  type Passage,
} from "@/lib/mail/translationDom";
import { escapeText, parseMarked, toBatches } from "@/lib/mail/translationMarkup";

/** Envois courts : la traduction s'affiche au fur et à mesure. */
const BATCH_CHARS = 3000;
const BATCH_ITEMS = 40;
const PARALLEL = 4;
/** Borne le coût d'un clic (un très long message en compte 20 000 environ). */
const MAX_CHARS = 60000;

/**
 * Traduit le message ouvert à l'endroit même où il s'affiche. Rien n'est
 * enregistré : l'original revient à la demande, ou dès qu'on quitte le message.
 */
export function useMessageTranslation({
  messageId,
  subject,
  lang,
  notify,
}: {
  messageId: string | undefined;
  subject: string;
  lang: string;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [translatedSubject, setTranslatedSubject] = useState<string | null>(null);
  /** Traductions déjà reçues pour ce message, par texte d'origine. */
  const known = useRef(new Map<string, string>());
  const original = useRef<{ body: HTMLElement; html: string } | null>(null);
  /** Change à chaque nouveau départ : un résultat tardif est alors ignoré. */
  const attempt = useRef(0);
  const wanted = useRef(false);

  const reset = useCallback(() => {
    attempt.current++;
    wanted.current = false;
    setActive(false);
    setLoading(false);
    setTranslatedSubject(null);
  }, []);

  useEffect(() => {
    reset();
    known.current = new Map();
    original.current = null;
    // Le composant démonté ne doit plus rien appliquer.
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      attempt.current++;
    };
  }, [messageId, lang, reset]);

  const showOriginal = useCallback(() => {
    if (original.current?.body.isConnected) {
      original.current.body.innerHTML = original.current.html;
    }
    reset();
  }, [reset]);

  const translate = useCallback(async () => {
    const body = frame.current?.contentDocument?.body;
    if (!body) return;
    const id = ++attempt.current;
    const current = () => id === attempt.current;
    const cache = known.current;
    wanted.current = true;
    if (original.current?.body !== body) original.current = { body, html: body.innerHTML };

    const title = escapeText(subject.trim());
    let pending = collectPassages(body);
    const sources = new Set([...(title ? [title] : []), ...pending.map((p) => p.source)]);
    if (!sources.size) {
      reset();
      return notify("Aucun texte à traduire", "error");
    }
    if ([...sources].reduce((sum, s) => sum + s.length, 0) > MAX_CHARS) {
      reset();
      return notify("Ce message est trop long pour être traduit", "error");
    }

    let failure: string | null = null;
    let broken: Passage[] = [];
    /** Place dans le message tout ce qui est déjà traduit. */
    const show = () => {
      const subjectText = title && cache.get(title);
      if (subjectText) {
        const parsed = parseMarked(subjectText, [], []);
        if (parsed) setTranslatedSubject(parsed.join(""));
      }
      pending = pending.filter((passage) => {
        const translated = cache.get(passage.source);
        if (translated === undefined) return true;
        if (!applyTranslation(passage, translated)) broken.push(passage);
        return false;
      });
      setActive(true);
    };
    const fetchAll = async (texts: string[]) => {
      const queue = toBatches(
        texts.filter((t) => !cache.has(t)),
        BATCH_CHARS,
        BATCH_ITEMS
      );
      const worker = async () => {
        for (let batch = queue.shift(); batch && current(); batch = queue.shift()) {
          try {
            const { results } = await apiJson<{ results: (string | null)[] }>("/api/mail/ai", {
              action: "translateSegments",
              segments: batch,
              targetLang: lang,
            });
            batch.forEach((source, i) => {
              if (results[i]) cache.set(source, results[i]);
            });
            if (current()) show();
          } catch (error) {
            failure = error instanceof Error ? error.message : "Erreur de traduction";
            // Le service ne répond pas : inutile d'insister sur la suite.
            queue.length = 0;
          }
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    };

    setLoading(true);
    // Déjà traduit (retour après « Voir l'original », images affichées).
    if ([...sources].some((s) => cache.has(s))) show();
    await fetchAll([...sources]);
    if (!current()) return;
    if (broken.length && !failure) {
      pending = [...pending, ...broken.flatMap(splitPassage)];
      broken = [];
      await fetchAll(pending.map((p) => p.source));
      if (!current()) return;
      show();
    }
    setLoading(false);

    const received = [...sources].filter((s) => cache.has(s));
    if (!received.length) {
      showOriginal();
      return notify(failure ?? "La traduction a échoué", "error");
    }
    if (failure || pending.length || broken.length) {
      return notify(failure ?? "Une partie du message n'a pas pu être traduite", "error");
    }
    if (received.every((s) => cache.get(s)?.trim() === s)) {
      showOriginal();
      notify(`Ce message est déjà en ${lang}`);
    }
  }, [lang, notify, reset, showOriginal, subject]);

  /** Le cadre se recharge quand on affiche les images : la traduction y revient. */
  const onFrameLoad = useCallback(() => {
    if (wanted.current) translate();
  }, [translate]);

  return { frame, active, loading, translatedSubject, translate, showOriginal, onFrameLoad };
}

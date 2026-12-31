"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chosenVoice, useVoices } from "@/hooks/useVoices";
import {
  guessLanguage,
  pickVoice,
  speak,
  speakableText,
  speechChunks,
} from "@/lib/mail/speech";
import { collectPassages, highlightPassages, type Passage } from "@/lib/mail/translationDom";

const QUOTED = "blockquote, .gmail_quote, [data-mail-quote]";

type Line = { text: string; passage?: Passage };

/** Ce qui sera lu : l'objet, puis le message sans les échanges précédents. */
function readingLines(body: HTMLElement, subject: string): Line[] {
  const passages = collectPassages(body);
  const own = passages.filter((p) => {
    // Le cadre a ses propres classes : `instanceof Element` y échouerait.
    const first = p.nodes[0];
    const el = first.nodeType === 1 ? (first as Element) : first.parentElement;
    return !el?.closest(QUOTED) && !/^&gt;/.test(p.source);
  });
  const lines: Line[] = (own.length ? own : passages).flatMap((passage) =>
    speechChunks(speakableText(passage.source)).map((text) => ({ text, passage }))
  );
  return lines.length ? [...speechChunks(subject).map((text) => ({ text })), ...lines] : [];
}

/** Lit le message affiché à voix haute, traduit ou non, en suivant le passage lu. */
export function useReadAloud({
  messageId,
  subject,
  frame,
  rate,
  notify,
}: {
  messageId: string | undefined;
  subject: string;
  frame: React.RefObject<HTMLIFrameElement | null>;
  rate: number;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  const voices = useVoices();
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const reading = useRef<{ lines: Line[]; index: number; lang: string } | null>(null);
  const halt = useRef<(() => void) | null>(null);

  const mark = useCallback(
    (passage?: Passage) => {
      const doc = frame.current?.contentDocument;
      if (doc) highlightPassages(doc, passage?.nodes[0].isConnected ? [passage] : []);
    },
    [frame]
  );

  const stop = useCallback(() => {
    if (!reading.current) return;
    halt.current?.();
    halt.current = null;
    reading.current = null;
    mark();
    setState("idle");
  }, [mark]);

  // Changer de message ou quitter la page coupe la lecture.
  useEffect(() => stop, [messageId, stop]);

  const play = useCallback(() => {
    if (!reading.current) {
      const body = frame.current?.contentDocument?.body;
      const lines = body ? readingLines(body, subject.trim()) : [];
      if (!lines.length) return notify("Aucun texte à lire", "error");
      const lang = guessLanguage(lines.map((l) => l.text).join(" "));
      reading.current = { lines, index: 0, lang };
    }
    const { lines, index: from, lang } = reading.current;
    halt.current = speak(
      lines.slice(from).map((l) => l.text),
      {
        lang,
        voice: pickVoice(voices, lang, chosenVoice()),
        rate,
        onStart: (i) => {
          if (reading.current) reading.current.index = from + i;
          mark(lines[from + i].passage);
        },
        onEnd: stop,
        onError: () => {
          stop();
          notify("La lecture n'a pas pu se faire : aucune voix disponible ici", "error");
        },
      }
    );
    setState("playing");
  }, [frame, mark, notify, rate, stop, subject, voices]);

  // La pause du navigateur ne marche pas partout : on arrête, puis on reprend
  // au début de la phrase.
  const pause = useCallback(() => {
    halt.current?.();
    halt.current = null;
    setState("paused");
  }, []);

  return { state, play, pause, stop };
}

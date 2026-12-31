"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Partie de l'API du navigateur utilisée ici, absente des types de TypeScript. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
}

function recognitionClass(): (new () => Recognition) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const FAILURES: Record<string, string> = {
  "not-allowed": "Le micro est bloqué : autorisez-le pour ce site dans votre navigateur",
  "service-not-allowed":
    "La dictée n'est pas permise ici : utilisez le micro du clavier de votre téléphone",
  "audio-capture": "Aucun micro trouvé",
  network: "La dictée a besoin d'une connexion internet",
  "language-not-supported": "Cette langue n'est pas prise en charge par votre navigateur",
};
/** Écoutes sans un mot avant d'arrêter le micro de nous-mêmes. */
const MAX_SILENCES = 2;

/** Dictée par le navigateur. S'arrête d'elle-même dès que `active` devient faux. */
export function useDictation({
  active,
  lang,
  onText,
  onError,
}: {
  active: boolean;
  lang: string;
  onText: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [listening, setListening] = useState(false);
  /** Mots entendus, pas encore définitifs. */
  const [heard, setHeard] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const handlers = useRef({ onText, onError });
  useEffect(() => {
    handlers.current = { onText, onError };
  });

  const start = useCallback(() => {
    const Recognizer = recognitionClass();
    if (!Recognizer || recognition.current) return;
    const rec = new Recognizer();
    let silences = 0;
    let failed = false;
    rec.lang = lang;
    // Android répète les mots en écoute continue : on y relance phrase par phrase.
    rec.continuous = !/Android/i.test(navigator.userAgent);
    rec.interimResults = true;
    const over = () => {
      wanted.current = false;
      recognition.current = null;
      setListening(false);
      setHeard("");
    };
    rec.onresult = (event) => {
      silences = 0;
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (!event.results[i].isFinal) pending += text;
        else if (text.trim()) handlers.current.onText(text);
      }
      setHeard(pending.trim());
    };
    rec.onerror = ({ error }) => {
      if (error === "no-speech") {
        silences++;
        return;
      }
      if (error === "aborted") return;
      failed = true;
      handlers.current.onError(FAILURES[error] ?? "La dictée s'est interrompue");
    };
    // Le navigateur coupe de lui-même après un silence : on reprend.
    rec.onend = () => {
      if (recognition.current !== rec) return;
      if (!wanted.current || failed || silences >= MAX_SILENCES) return over();
      try {
        rec.start();
      } catch {
        over();
      }
    };
    recognition.current = rec;
    wanted.current = true;
    try {
      rec.start();
      setListening(true);
    } catch {
      over();
      handlers.current.onError("La dictée n'a pas pu démarrer");
    }
  }, [lang]);

  /** Fin demandée : les derniers mots prononcés arrivent encore. */
  const stop = useCallback(() => {
    wanted.current = false;
    recognition.current?.stop();
  }, []);

  useEffect(() => {
    if (!active) return;
    return () => {
      const rec = recognition.current;
      wanted.current = false;
      recognition.current = null;
      setListening(false);
      setHeard("");
      rec?.abort();
    };
  }, [active]);

  return { supported: !!recognitionClass(), listening, heard, start, stop };
}

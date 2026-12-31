"use client";

import { useCallback, useEffect, useState } from "react";
import { canSpeak } from "@/lib/mail/speech";

const KEY = "webmail.voice";

/** Voix de l'appareil, que certains navigateurs ne donnent qu'après un moment. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!canSpeak()) return;
    const synth = window.speechSynthesis;
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.("voiceschanged", read);
    return () => synth.removeEventListener?.("voiceschanged", read);
  }, []);
  return voices;
}

export function chosenVoice(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/** Voix préférée, gardée sur l'appareil : chacun a les siennes. */
export function useChosenVoice() {
  const [voice, setVoice] = useState("");
  useEffect(() => setVoice(chosenVoice()), []);
  const choose = useCallback((uri: string) => {
    setVoice(uri);
    try {
      localStorage.setItem(KEY, uri);
    } catch {
      // Stockage refusé : le choix vaut jusqu'à la fermeture des réglages.
    }
  }, []);
  return [voice, choose] as const;
}

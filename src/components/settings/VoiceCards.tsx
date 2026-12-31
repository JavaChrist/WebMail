"use client";

import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { useChosenVoice, useVoices } from "@/hooks/useVoices";
import {
  canSpeak,
  pickVoice,
  speak,
  SPEECH_LANGUAGES,
  voiceLabel,
  voicesFor,
} from "@/lib/mail/speech";
import type { SectionProps } from "./sections";
import { Card, SECONDARY_BUTTON, Select } from "./ui";

const LANG = "fr-FR";
const RATES = [
  { value: 0.8, label: "Lente" },
  { value: 1, label: "Normale" },
  { value: 1.2, label: "Rapide" },
  { value: 1.5, label: "Très rapide" },
] as const;

/** Voix de lecture et langue de dictée. */
export default function VoiceCards({ showToast }: Pick<SectionProps, "showToast">) {
  const { settings, update } = useSettings();
  const { voiceRate, dictationLang } = settings.ai;
  const voices = useVoices();
  const [chosen, choose] = useChosenVoice();
  const [trying, setTrying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const silence = () => {
    stop.current?.();
    stop.current = null;
    setTrying(false);
  };
  useEffect(() => () => stop.current?.(), []);

  const list = voicesFor(voices, LANG);
  const tryVoice = () => {
    if (trying) return silence();
    setTrying(true);
    stop.current = speak(["Bonjour, voici la voix qui lira vos messages."], {
      lang: LANG,
      voice: pickVoice(voices, LANG, chosen),
      rate: voiceRate,
      onEnd: () => setTrying(false),
      onError: () => {
        setTrying(false);
        showToast("Aucune voix disponible sur cet appareil", "error");
      },
    });
  };

  return (
    <>
      <Card title="Synthèse vocale" description="La voix qui lit vos messages">
        <div className="flex flex-wrap gap-4">
          <Select
            label="Voix"
            value={list.some((v) => v.voiceURI === chosen) ? chosen : ""}
            choices={[
              { value: "", label: "Automatique" },
              ...list.map((v) => ({ value: v.voiceURI, label: voiceLabel(v) })),
            ]}
            onChange={(value) => {
              silence();
              choose(value);
            }}
          />
          <Select
            label="Vitesse"
            value={voiceRate}
            choices={[...RATES]}
            onChange={(value) => {
              silence();
              update("ai", { voiceRate: value });
            }}
          />
        </div>
        {canSpeak() && (
          <button type="button" onClick={tryVoice} className={SECONDARY_BUTTON}>
            {trying ? <Square size={15} fill="currentColor" /> : <Volume2 size={17} />}
            {trying ? "Arrêter" : "Essayer la voix"}
          </button>
        )}
        <p className="text-[13px] text-muted">
          Les voix viennent de cet appareil et de son navigateur : le choix vaut pour cet
          appareil seulement. Une voix « en ligne » reçoit le texte lu chez l&apos;éditeur du
          navigateur ; elle ne sert que si vous la choisissez, ou si l&apos;appareil n&apos;en a pas
          d&apos;autre.
        </p>
      </Card>
      <Card title="Dictée" description="Écrire un message à la voix">
        <Select
          label="Langue dictée"
          value={dictationLang}
          choices={SPEECH_LANGUAGES.map(({ value, label }) => ({ value, label }))}
          onChange={(value) => update("ai", { dictationLang: value })}
        />
        <p className="text-[13px] text-muted">
          En français, dites « virgule », « point », « point d&apos;interrogation », « à la
          ligne » ou « nouveau paragraphe ». La reconnaissance est faite par votre navigateur,
          qui peut envoyer votre voix à son éditeur (Google, Microsoft ou Apple).
        </p>
      </Card>
    </>
  );
}

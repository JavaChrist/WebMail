"use client";

import { useSettings } from "@/context/SettingsContext";
import type { Settings } from "@/lib/settings";
import { Card, Select, Toggle } from "./ui";

const LANGUAGES: Settings["ai"]["targetLang"][] = [
  "français", "anglais", "espagnol", "allemand", "italien", "portugais",
];

export default function AiSection() {
  const { settings, update } = useSettings();
  return (
    <>
      <Card
        title="Utilisation"
        description="Corriger, reformuler et traduire vos messages"
        open
      >
        <Toggle
          label="Proposer l'assistant IA"
          checked={settings.ai.enabled}
          onChange={(value) => update("ai", { enabled: value })}
        />
        <p className="text-[13px] text-muted">
          Quand vous utilisez l&apos;assistant, le texte du message concerné est envoyé
          au service d&apos;IA. Rien n&apos;est envoyé tant que vous ne cliquez pas.
        </p>
      </Card>
      {settings.ai.enabled && (
        <Card title="Traduction" description="Langue demandée à l'assistant">
          <Select
            label="Traduire vers"
            value={settings.ai.targetLang}
            choices={LANGUAGES.map((l) => ({
              value: l,
              label: l[0].toUpperCase() + l.slice(1),
            }))}
            onChange={(value) => update("ai", { targetLang: value })}
          />
        </Card>
      )}
    </>
  );
}

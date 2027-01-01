"use client";

import { useSettings } from "@/context/SettingsContext";
import { MAX_SUMMARIES, SUMMARY_LENGTHS } from "@/lib/mail/summary";
import type { Settings } from "@/lib/settings";
import { UserMinus } from "lucide-react";
import ConnectorCard from "./ConnectorCard";
import DocumentsCard from "./DocumentsCard";
import PersonalAssistantCard from "./PersonalAssistantCard";
import { useAssistants } from "./useAssistants";
import SenderList from "./SenderList";
import VoiceCards from "./VoiceCards";
import type { SectionProps } from "./sections";
import { Card, Group, Radios, Select, Toggle } from "./ui";

const LANGUAGES: Settings["ai"]["targetLang"][] = [
  "français", "anglais", "espagnol", "allemand", "italien", "portugais",
];

export default function AiSection({ accounts, showToast }: SectionProps) {
  const assistants = useAssistants(showToast);
  const { settings, update } = useSettings();
  const { ai } = settings;
  return (
    <>
      <Card
        title="Utilisation"
        description="Corriger, reformuler, traduire et résumer vos messages"
        open
      >
        <Toggle
          label="Proposer l'assistant IA"
          checked={settings.ai.enabled}
          onChange={(value) => update("ai", { enabled: value })}
        />
        <p className="text-[13px] text-muted">
          Quand vous utilisez l&apos;assistant, le texte du message concerné est envoyé
          au service d&apos;IA. Rien n&apos;est envoyé tant que vous ne cliquez
          pas, sauf si vous activez le résumé automatique.
        </p>
      </Card>
      {settings.ai.enabled && (
        <Card title="Résumés" description="L'essentiel d'un message en quelques phrases" open>
          <Group
            title="Résumé automatique"
            hint={`Résume d'office les ${MAX_SUMMARIES} messages les plus récents de la boîte de réception affichée`}
          >
            <Toggle
              label="Résumer automatiquement les messages récents"
              checked={ai.summaryAuto}
              onChange={(value) => update("ai", { summaryAuto: value })}
            />
            <Toggle
              label="Afficher les résumés dans la liste"
              checked={ai.summaryInList}
              onChange={(value) => update("ai", { summaryInList: value })}
            />
          </Group>
          <Radios
            title="Étendue du résumé"
            value={ai.summaryLength}
            choices={SUMMARY_LENGTHS}
            onChange={(value) => update("ai", { summaryLength: value })}
          />
          <Group
            title="Exclus du résumé automatique"
            hint="Leurs messages ne sont jamais envoyés d'office à l'assistant"
          >
            <SenderList
              senders={ai.summaryExcluded}
              onChange={(list) => update("ai", { summaryExcluded: list })}
              icon={UserMinus}
              label="Expéditeur à exclure des résumés"
              empty="Aucun expéditeur exclu."
              showToast={showToast}
            />
          </Group>
        </Card>
      )}
      {settings.ai.enabled && (
        <Card title="Langue" description="Pour les traductions et les résumés">
          <Select
            label="Traduire et résumer en"
            value={settings.ai.targetLang}
            choices={LANGUAGES.map((l) => ({
              value: l,
              label: l[0].toUpperCase() + l.slice(1),
            }))}
            onChange={(value) => update("ai", { targetLang: value })}
          />
        </Card>
      )}
      <VoiceCards showToast={showToast} />
      <ConnectorCard showToast={showToast} {...assistants} />
      <PersonalAssistantCard accounts={accounts} showToast={showToast} {...assistants} />
      <DocumentsCard showToast={showToast} />
    </>
  );
}

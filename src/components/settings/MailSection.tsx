"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/context/SettingsContext";
import { getFoldersByAccount } from "@/lib/mail/folderService";
import type { Settings } from "@/lib/settings";
import type { MailFolder } from "@/types/mail";
import type { SectionProps } from "./sections";
import { Card, Group, Radios, Toggle } from "./ui";

const BAR = "rounded border bg-surface";
const LAYOUTS: {
  id: Settings["mail"]["layout"];
  label: string;
  preview: React.ReactNode;
}[] = [
  {
    id: "right",
    label: "Verticale",
    preview: (
      <>
        <span className={`${BAR} w-1/3`} />
        <span className={`${BAR} flex-1`} />
      </>
    ),
  },
  {
    id: "bottom",
    label: "Horizontale",
    preview: (
      <span className="flex flex-1 flex-col gap-2">
        <span className={`${BAR} h-1/3`} />
        <span className={`${BAR} flex-1`} />
      </span>
    ),
  },
  {
    id: "list",
    label: "Liste",
    preview: (
      <span className="flex flex-1 flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`${BAR} flex-1`} />
        ))}
      </span>
    ),
  },
];

export default function MailSection({ accounts, showToast }: SectionProps) {
  const { settings, update } = useSettings();
  const mail = settings.mail;
  const [folders, setFolders] = useState<Record<string, MailFolder[]>>({});

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      accounts.map(async (a) => [a.id, await getFoldersByAccount(a.id)] as const)
    )
      .then((entries) => {
        if (!cancelled) setFolders(Object.fromEntries(entries));
      })
      .catch(() => showToast("Les dossiers n'ont pas pu être chargés", "error"));
    return () => {
      cancelled = true;
    };
  }, [accounts, showToast]);

  const showFolder = (id: string, visible: boolean) =>
    update("mail", {
      hiddenFolders: visible
        ? mail.hiddenFolders.filter((f) => f !== id)
        : [...mail.hiddenFolders, id],
    });

  return (
    <>
      <Card title="Disposition" description="Place de la liste et du message" open>
        <div className="flex flex-wrap gap-4">
          {LAYOUTS.map(({ id, label, preview }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mail.layout === id}
              onClick={() => update("mail", { layout: id })}
              className="flex w-[130px] flex-col gap-2 rounded-[11px] text-sm sm:w-[150px]"
            >
              <span
                className={`flex h-[104px] w-full gap-2 rounded-[11px] border bg-subtle p-2.5 ${
                  mail.layout === id ? "ring-[3px] ring-accent-text" : ""
                }`}
              >
                {preview}
              </span>
              <span className="w-full text-center">{label}</span>
            </button>
          ))}
        </div>
        <p className="text-[13px] text-muted">
          Sur téléphone, le message ouvert prend toujours tout l&apos;écran.
        </p>
      </Card>

      <Card title="Lecture" description="Présentation des messages">
        <Radios
          title="Marquer comme lu"
          value={mail.markRead}
          choices={[
            { value: "open", label: "Dès l'ouverture" },
            { value: "delay", label: "Après 5 secondes" },
            { value: "never", label: "Jamais automatiquement" },
          ]}
          onChange={(value) => update("mail", { markRead: value })}
        />
        <Radios
          title="Après une suppression ou un classement"
          value={mail.afterDelete}
          choices={[
            { value: "list", label: "Revenir à la liste" },
            { value: "next", label: "Ouvrir le message suivant" },
          ]}
          onChange={(value) => update("mail", { afterDelete: value })}
        />
        <Toggle
          label="Texte brut plutôt que mise en forme"
          checked={mail.plainText}
          onChange={(value) => update("mail", { plainText: value })}
        />
      </Card>

      <Card title="Rédiger et répondre" description="Citation et pièces jointes">
        <div className="flex flex-col">
          <Toggle
            label="Citer le message d'origine dans la réponse"
            checked={mail.quoteOriginal}
            onChange={(value) => update("mail", { quoteOriginal: value })}
          />
          <Toggle
            label="M'avertir si j'oublie une pièce jointe annoncée"
            checked={mail.attachmentReminder}
            onChange={(value) => update("mail", { attachmentReminder: value })}
          />
        </div>
      </Card>

      <Card title="Dossiers" description="Choisir les dossiers affichés">
        {accounts.map((a) => (
          <Group key={a.id} title={a.displayName}>
            <div className="flex flex-col">
              {(folders[a.id] ?? [])
                // La réception reste toujours visible.
                .filter((f) => f.folderType !== "inbox")
                .map((f) => (
                  <Toggle
                    key={f.id}
                    label={f.name}
                    checked={!mail.hiddenFolders.includes(f.id)}
                    onChange={(visible) => showFolder(f.id, visible)}
                  />
                ))}
            </div>
          </Group>
        ))}
        <p className="text-[13px] text-muted">
          Un dossier masqué continue de recevoir ses messages.
        </p>
      </Card>
    </>
  );
}

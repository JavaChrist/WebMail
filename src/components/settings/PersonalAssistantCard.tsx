"use client";

import { useState } from "react";
import { Bot } from "lucide-react";
import { KEY_RIGHTS, type Access, type Connection } from "@/lib/connector/rights";
import { describe } from "./ConnectorCard";
import CopyField from "./CopyField";
import type { SectionProps } from "./sections";
import {
  Card,
  FIELD,
  Group,
  LINK_BUTTON,
  Note,
  PRIMARY_BUTTON,
  Radios,
  Row,
  Toggle,
} from "./ui";
import type { Assistants } from "./useAssistants";

/** Assistant qui parle à des tiers : sa clé et ses droits, limités exprès. */
export default function PersonalAssistantCard({
  accounts,
  showToast,
  connections,
  address,
  change,
  disconnect,
}: Pick<SectionProps, "accounts" | "showToast"> & Assistants) {
  const [name, setName] = useState("");
  const [created, setCreated] = useState<{ name: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = connections?.filter((c) => c.kind === "key") ?? [];

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const answer = await change({ create: name });
    setBusy(false);
    if (!answer?.key) return;
    setCreated({ name: name.trim(), key: answer.key });
    setName("");
  };

  const save = async (c: Connection, patch: Partial<Access>) => {
    const { rights, mailboxes, anyRecipient } = c;
    setBusy(true);
    await change({ id: c.id, access: { rights, mailboxes, anyRecipient, ...patch } });
    setBusy(false);
  };

  const flip = <T,>(list: T[], item: T, on: boolean) =>
    on ? [...list, item] : list.filter((x) => x !== item);

  return (
    <Card
      title="Assistant personnel"
      description="Ouvrir à votre assistant vocal les boîtes et les droits de votre choix"
    >
      {mine.length > 0 && (
        <Group title="Assistants et accès">
          <div className="divide-y divide-line rounded-xl border">
            {mine.map((c) => (
              <div key={c.id}>
                <Row icon={<Bot size={19} />} title={c.name} detail={describe(c)}>
                  <button type="button" className={LINK_BUTTON} onClick={() => disconnect(c)}>
                    Déconnecter
                  </button>
                </Row>
                <fieldset disabled={busy} className="flex flex-col gap-4 px-4 pb-4">
                  <legend className="sr-only">Accès de {c.name}</legend>
                  <Group title="Ses boîtes" hint="Il ne lit et n'envoie que depuis celles-ci. Une boîte absente s'ajoute dans Comptes.">
                    {accounts.map((a) => (
                      <Toggle
                        key={a.id}
                        label={a.email}
                        checked={c.mailboxes?.includes(a.id) ?? false}
                        onChange={(on) =>
                          save(c, { mailboxes: flip(c.mailboxes ?? [], a.id, on) })
                        }
                      />
                    ))}
                  </Group>
                  <Group title="Ses droits">
                    {KEY_RIGHTS.map((r) => (
                      <div key={r.id}>
                        <Toggle
                          label={r.label}
                          checked={c.rights.includes(r.id)}
                          onChange={(on) => save(c, { rights: flip(c.rights, r.id, on) })}
                        />
                        <p className="pl-7 text-[13px] text-muted">{r.detail}</p>
                      </div>
                    ))}
                  </Group>
                  {c.rights.includes("send") && (
                    <Radios
                      title={`${c.name} peut écrire`}
                      value={c.anyRecipient ? "all" : "known"}
                      choices={[
                        { value: "known", label: "À vous, à vos contacts et en réponse à un email" },
                        { value: "all", label: "À toutes les adresses" },
                      ]}
                      onChange={(value) => save(c, { anyRecipient: value === "all" })}
                    />
                  )}
                </fieldset>
              </div>
            ))}
          </div>
        </Group>
      )}
      {created && mine.some((c) => c.name === created.name) && (
        <Group
          title={`Connecter ${created.name}`}
          hint="Dans ElevenLabs : ajouter un serveur MCP, type « Streamable HTTP », avec cette adresse et cette clé comme jeton secret (en-tête Authorization)."
        >
          <CopyField value={address} label="Adresse" showToast={showToast} />
          <CopyField value={`Bearer ${created.key}`} label="Clé" showToast={showToast} />
          <Note>Copiez la clé maintenant : elle ne sera plus affichée.</Note>
        </Group>
      )}
      <form onSubmit={create}>
        <Group title="Ajouter un assistant" hint="Une clé lui est propre, à couper quand vous voulez">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              placeholder="Nom de l'assistant"
              aria-label="Nom de l'assistant"
              className={`${FIELD} min-w-0 flex-[0_1_260px]`}
            />
            <button type="submit" disabled={busy || !name.trim()} className={PRIMARY_BUTTON}>
              Créer la clé
            </button>
          </div>
        </Group>
      </form>
      <p className="text-[13px] text-muted">
        S&apos;il parle à des inconnus, n&apos;ouvrez que ce qu&apos;un appelant peut entendre.
        Ce qu&apos;il envoie se retrouve dans « Envoyés ».
      </p>
    </Card>
  );
}

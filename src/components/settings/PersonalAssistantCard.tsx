"use client";

import { useState } from "react";
import { Bot, History } from "lucide-react";
import {
  KEY_RIGHTS,
  PROFILES,
  type Connection,
  type Profile,
  type Right,
} from "@/lib/connector/rights";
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
  Rows,
  Select,
  Toggle,
} from "./ui";
import type { Assistants } from "./useAssistants";

const moment = (time: number) =>
  new Date(time).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

/** Assistants munis d'une clé : une boîte et un usage chacun, fixés à la création. */
export default function PersonalAssistantCard({
  accounts,
  showToast,
  connections,
  activity,
  locked,
  address,
  change,
  disconnect,
}: Pick<SectionProps, "accounts" | "showToast"> & Assistants) {
  const [name, setName] = useState("");
  const [profile, setProfile] = useState<Profile>("internal");
  const [mailbox, setMailbox] = useState("");
  const [created, setCreated] = useState<{ name: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = connections?.filter((c) => c.kind === "key") ?? [];

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const answer = await change({ create: { name, profile, mailbox } });
    setBusy(false);
    if (!answer?.key) return;
    setCreated({ name: name.trim(), key: answer.key });
    setName("");
    setMailbox("");
  };

  const flip = async (c: Connection, right: Right, on: boolean) => {
    setBusy(true);
    await change({
      id: c.id,
      rights: on ? [...c.rights, right] : c.rights.filter((r) => r !== right),
    });
    setBusy(false);
  };

  return (
    <Card
      title="Assistant personnel"
      description="Donner à votre assistant vocal une boîte et des droits limités"
    >
      {mine.length > 0 && (
        <Group title="Assistants et accès">
          <div className="divide-y divide-line rounded-xl border">
            {mine.map((c) => {
              const usage = PROFILES.find((p) => p.id === c.profile);
              const box = accounts.find((a) => c.mailboxes?.includes(a.id));
              return (
                <div key={c.id}>
                  <Row
                    icon={<Bot size={19} />}
                    title={c.name}
                    detail={
                      usage
                        ? `${usage.label}. ${box?.email ?? "Boîte supprimée"}. ${describe(c)}`
                        : "Ancienne clé, bloquée. Déconnectez-la, puis créez-en une avec un usage."
                    }
                  >
                    <button type="button" className={LINK_BUTTON} onClick={() => disconnect(c)}>
                      Déconnecter
                    </button>
                  </Row>
                  {usage && (
                    <fieldset disabled={busy} className="flex flex-col px-4 pb-4">
                      <legend className="sr-only">Droits de {c.name}</legend>
                      {KEY_RIGHTS.filter((r) => r.profile === c.profile).map((r) => (
                        <fieldset key={r.id} disabled={locked.includes(r.id)}>
                          <Toggle
                            label={r.label}
                            checked={c.rights.includes(r.id)}
                            onChange={(on) => flip(c, r.id, on)}
                          />
                          <p className="pl-7 text-[13px] text-muted">
                            {locked.includes(r.id)
                              ? "Désactivé sur le serveur pour tous les assistants"
                              : r.detail}
                          </p>
                        </fieldset>
                      ))}
                    </fieldset>
                  )}
                </div>
              );
            })}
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
      <form onSubmit={create} className="flex flex-col gap-4">
        <Group
          title="Ajouter un assistant"
          hint="Une clé lui est propre, à couper quand vous voulez. Son usage et sa boîte ne changent plus ensuite."
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            placeholder="Nom de l'assistant"
            aria-label="Nom de l'assistant"
            className={`${FIELD} max-w-[320px]`}
          />
        </Group>
        <Radios
          title="Usage"
          value={profile}
          choices={PROFILES.map((p) => ({ value: p.id, label: `${p.label} : ${p.detail}` }))}
          onChange={setProfile}
        />
        <Select
          label="Sa boîte"
          value={mailbox}
          choices={[
            { value: "", label: "Choisir une boîte" },
            ...accounts.map((a) => ({ value: a.id, label: a.email })),
          ]}
          onChange={setMailbox}
        />
        <button type="submit" disabled={busy || !name.trim() || !mailbox} className={PRIMARY_BUTTON}>
          Créer la clé
        </button>
      </form>
      {activity.length > 0 && (
        <Group title="Dernières actions" hint="Gardées 90 jours, sans adresse ni contenu">
          <Rows>
            {activity.map((a) => (
              <Row
                key={a.id}
                icon={<History size={17} className="flex-none text-muted" />}
                title={`${a.name} : ${a.tool}`}
                detail={`${moment(a.at)}, ${a.outcome.replace("_", " ")}`}
              />
            ))}
          </Rows>
        </Group>
      )}
    </Card>
  );
}

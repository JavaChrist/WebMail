"use client";

import { useState } from "react";
import { Ban, ShieldCheck } from "lucide-react";
import { addBlockedSender, removeBlockedSender } from "@/lib/mail/accountService";
import { useSettings } from "@/context/SettingsContext";
import { isSenderEntry } from "@/lib/mail/rules";
import type { MailAccount } from "@/types/mail";
import type { SectionProps } from "./sections";
import { Card, FIELD, Group, LINK_BUTTON, Note, PRIMARY_BUTTON, Row, Rows } from "./ui";

const INVALID = "Indiquez une adresse, ou un domaine comme @exemple.fr";

/** Expéditeurs sûrs : communs à toutes les boîtes. */
function SafeList({ showToast }: Pick<SectionProps, "showToast">) {
  const { settings, update } = useSettings();
  const { safeSenders } = settings.mail;
  const [value, setValue] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const entry = value.trim().toLowerCase();
    if (!isSenderEntry(entry)) return showToast(INVALID, "error");
    update("mail", { safeSenders: [...safeSenders, entry] });
    setValue("");
  };

  return (
    <Card
      title="Expéditeurs sûrs"
      description="Leurs nouveaux messages arrivés dans le spam reviennent en réception"
      open
    >
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          type="text"
          inputMode="email"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="adresse@exemple.fr ou @exemple.fr"
          aria-label="Expéditeur sûr à ajouter"
          className={`${FIELD} min-w-0 max-w-[420px] flex-[1_1_220px]`}
        />
        <button type="submit" disabled={!value.trim()} className={PRIMARY_BUTTON}>
          Ajouter
        </button>
      </form>
      {safeSenders.length > 0 ? (
        <Rows>
          {safeSenders.map((sender) => (
            <Row key={sender} icon={<ShieldCheck size={18} />} title={sender}>
              <button
                type="button"
                className={LINK_BUTTON}
                onClick={() =>
                  update("mail", { safeSenders: safeSenders.filter((x) => x !== sender) })
                }
              >
                Retirer
              </button>
            </Row>
          ))}
        </Rows>
      ) : (
        <p className="text-[13px] text-muted">Aucun expéditeur sûr.</p>
      )}
      <p className="text-[13px] text-muted">
        Cette liste vaut pour toutes vos boîtes et l&apos;emporte sur les expéditeurs bloqués.
      </p>
    </Card>
  );
}

function BlockedList({
  account,
  reloadAccounts,
  showToast,
}: { account: MailAccount } & Omit<SectionProps, "accounts">) {
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const blocked = account.blockedSenders ?? [];

  const run = async (action: () => Promise<void>, done: string) => {
    setSaving(true);
    try {
      await action();
      await reloadAccounts();
      showToast(done);
      return true;
    } catch {
      showToast("La liste n'a pas pu être modifiée", "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!isSenderEntry(value)) return showToast(INVALID, "error");
    if (await run(() => addBlockedSender(account.id, value), "Expéditeur bloqué")) {
      setEmail("");
    }
  };

  return (
    <Group title={account.displayName} hint={account.email}>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          type="text"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="adresse@exemple.fr ou @exemple.fr"
          aria-label={`Adresse à bloquer pour ${account.displayName}`}
          className={`${FIELD} min-w-0 max-w-[420px] flex-[1_1_220px]`}
        />
        <button type="submit" disabled={saving || !email.trim()} className={PRIMARY_BUTTON}>
          Bloquer
        </button>
      </form>
      {blocked.length > 0 ? (
        <Rows>
          {blocked.map((sender) => (
            <Row key={sender} icon={<Ban size={18} />} title={sender}>
              <button
                type="button"
                disabled={saving}
                className={LINK_BUTTON}
                onClick={() =>
                  run(
                    () => removeBlockedSender(account.id, sender),
                    "Expéditeur débloqué"
                  )
                }
              >
                Débloquer
              </button>
            </Row>
          ))}
        </Rows>
      ) : (
        <p className="text-[13px] text-muted">Aucun expéditeur bloqué.</p>
      )}
    </Group>
  );
}

export default function SpamSection({ accounts, ...actions }: SectionProps) {
  return (
    <>
      <SafeList showToast={actions.showToast} />
      <Card
        title="Expéditeurs bloqués"
        description="Leurs prochains messages vont directement dans le spam"
      >
        {accounts.map((a) => (
          <BlockedList key={a.id} account={a} {...actions} />
        ))}
      </Card>
      <Card
        title="Niveau de détection"
        description="Filtrage réalisé avant l'arrivée du message"
      >
        <Note>
          Le niveau de détection se règle chez votre hébergeur. WebMail respecte son tri
          et y ajoute votre liste.
        </Note>
      </Card>
    </>
  );
}

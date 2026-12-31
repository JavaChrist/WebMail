"use client";

import { useState } from "react";
import { Ban } from "lucide-react";
import { addBlockedSender, removeBlockedSender } from "@/lib/mail/accountService";
import { isValidEmail } from "@/lib/mail/text";
import type { MailAccount } from "@/types/mail";
import type { SectionProps } from "./sections";
import { Card, FIELD, Group, LINK_BUTTON, Note, PRIMARY_BUTTON, Row, Rows } from "./ui";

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
    if (!isValidEmail(value)) return showToast("Adresse invalide", "error");
    if (await run(() => addBlockedSender(account.id, value), "Expéditeur bloqué")) {
      setEmail("");
    }
  };

  return (
    <Group title={account.displayName} hint={account.email}>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Adresse à bloquer"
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
      <Card
        title="Expéditeurs bloqués"
        description="Leurs prochains messages vont directement dans le spam"
        open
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

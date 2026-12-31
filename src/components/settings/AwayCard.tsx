"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { awayState, type Away } from "@/lib/mail/away";
import type { MailAccount } from "@/types/mail";
import type { SectionProps } from "./sections";
import {
  AccountDot,
  Card,
  FIELD,
  LINK_BUTTON,
  Note,
  PRIMARY_BUTTON,
  Row,
  Rows,
  SECONDARY_BUTTON,
} from "./ui";

const DEFAULT_TEXT =
  "Bonjour,\n\nMerci pour votre message. Je suis absent(e) en ce moment et je vous répondrai à mon retour.\n\nCordialement";

/** Date locale « AAAA-MM-JJ » pour un champ date. */
const toField = (time: number) => {
  const d = new Date(time);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
/** Minuit, heure locale, `shift` jours après la date du champ ; 0 si vide. */
const fromField = (value: string, shift = 0) => {
  const [y, m, d] = value.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d + shift).getTime() : 0;
};
const lastDay = (away: Away) => new Date(away.end).setDate(new Date(away.end).getDate() - 1);
const say = (time: number) =>
  new Date(time).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function describe(away: Away | undefined): string {
  const state = awayState(away, Date.now());
  if (!away || state === "off") return "Désactivé";
  if (state === "over") return `Terminé le ${say(lastDay(away))}`;
  const until = away.end ? `jusqu'au ${say(lastDay(away))} inclus` : "jusqu'à son arrêt";
  return state === "planned" ? `Prévu du ${say(away.start)}, ${until}` : `Actif ${until}`;
}

function AwayModal({
  account,
  away,
  onClose,
  onSave,
  showToast,
}: {
  account: MailAccount;
  away: Away | undefined;
  onClose: () => void;
  onSave: (away: Away) => void;
  showToast: SectionProps["showToast"];
}) {
  useUnsavedWork(true);
  // Une absence passée ne sert que de modèle : ses dates sont à choisir de nouveau.
  const [opened] = useState(() => Date.now());
  const current = ["active", "planned"].includes(awayState(away, opened));
  const [from, setFrom] = useState(toField((current && away?.start) || opened));
  const [to, setTo] = useState(current && away?.end ? toField(lastDay(away)) : "");
  const [subject, setSubject] = useState(away?.subject ?? "");
  const [text, setText] = useState(away?.text || DEFAULT_TEXT);

  const save = () => {
    const start = fromField(from);
    const end = fromField(to, 1);
    if (!start) return showToast("Choisissez le premier jour d'absence", "error");
    if (end && end <= start) return showToast("Le dernier jour précède le premier", "error");
    if (end && end <= Date.now()) return showToast("Le dernier jour est déjà passé", "error");
    if (!text.trim()) return showToast("Écrivez le message d'absence", "error");
    onSave({
      accountId: account.id,
      enabled: true,
      start,
      end,
      subject: subject.trim(),
      text: text.trim(),
      // Une absence en cours garde son repère : personne n'est prévenu deux fois.
      since: (current && away?.since) || Date.now(),
    });
  };

  const field = "flex flex-col gap-1.5 text-sm font-semibold";
  return (
    <Modal
      title="Message d'absence"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="button" onClick={save} className={PRIMARY_BUTTON}>
            {current ? "Enregistrer" : "Activer"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="break-words text-sm text-muted">Réponse envoyée depuis {account.email}</p>
        <div className="flex flex-wrap gap-4">
          <label className={`${field} flex-[1_1_180px]`}>
            Premier jour
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className={`${field} flex-[1_1_180px]`}>
            Dernier jour (facultatif)
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className={FIELD}
            />
          </label>
        </div>
        <label className={field}>
          Objet (facultatif)
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Réponse automatique : objet du message reçu"
            maxLength={200}
            className={FIELD}
          />
        </label>
        <label className={field}>
          Message
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            maxLength={5000}
            className={`${FIELD} resize-y py-2.5 leading-relaxed`}
          />
        </label>
        <Note>
          Chaque personne reçoit cette réponse une fois par semaine au plus. Les lettres
          d&apos;information, les listes, les adresses « ne pas répondre » et les spams n&apos;en
          reçoivent pas.
        </Note>
      </div>
    </Modal>
  );
}

export default function AwayCard({
  accounts,
  showToast,
}: Pick<SectionProps, "accounts" | "showToast">) {
  const { settings, update } = useSettings();
  const { aways } = settings.mail;
  const [editing, setEditing] = useState<MailAccount | null>(null);
  const awayOf = (id: string) => aways.find((a) => a.accountId === id);
  const save = (away: Away) =>
    update("mail", { aways: [...aways.filter((a) => a.accountId !== away.accountId), away] });

  return (
    <Card title="Message d'absence" description="Répondre automatiquement pendant vos congés">
      <Rows>
        {accounts.map((account) => {
          const away = awayOf(account.id);
          const on = ["active", "planned"].includes(awayState(away, Date.now()));
          return (
            <Row
              key={account.id}
              icon={<AccountDot color={account.color} />}
              title={account.email}
              detail={describe(away)}
            >
              <button type="button" className={LINK_BUTTON} onClick={() => setEditing(account)}>
                {on ? "Modifier" : "Activer"}
              </button>
              {away && on && (
                <button
                  type="button"
                  className={LINK_BUTTON}
                  onClick={() => {
                    save({ ...away, enabled: false });
                    showToast("Message d'absence arrêté");
                  }}
                >
                  Arrêter
                </button>
              )}
            </Row>
          );
        })}
      </Rows>
      <p className="text-[13px] text-muted">
        La réponse part à la relève suivante, dans les 5 minutes, même quand WebMail est fermé. Si
        un message d&apos;absence est déjà actif chez votre hébergeur, arrêtez-le pour ne pas
        répondre deux fois.
      </p>

      {editing && (
        <AwayModal
          account={editing}
          away={awayOf(editing.id)}
          showToast={showToast}
          onClose={() => setEditing(null)}
          onSave={(away) => {
            save(away);
            setEditing(null);
            showToast(
              awayState(away, Date.now()) === "planned"
                ? "Message d'absence programmé"
                : "Message d'absence activé"
            );
          }}
        />
      )}
    </Card>
  );
}

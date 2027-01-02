"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, ShieldCheck } from "lucide-react";
import Checkbox from "@/components/mail/Checkbox";
import Modal from "@/components/Modal";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { toEntries, type ContactEntry } from "@/lib/contactBook";
import { cleanupLots, type CleanupLots } from "@/lib/contactCleanup";
import { apiFetch } from "@/lib/mail/apiClient";
import type { Contact } from "@/types/contact";

const LOTS: { key: Exclude<keyof CleanupLots, "kept">; title: string; text: string }[] = [
  {
    key: "automatic",
    title: "Envois automatiques",
    text: "Adresses no-reply, newsletters, notifications et factures. Cochés d'office.",
  },
  {
    key: "duplicates",
    title: "Doublons exacts",
    text: "Même adresse qu'une autre fiche, qui reste. Cochés d'office.",
  },
  {
    key: "services",
    title: "Enseignes et services",
    text: "Adresses du type contact@ ou support@ à qui vous n'avez jamais écrit.",
  },
  {
    key: "unknown",
    title: "Autres, jamais contactés",
    text: "Peut contenir de vraies personnes qui vous ont écrit, et des indésirables. À regarder.",
  },
];

const idsOf = (contacts: Contact[]) => contacts.map((c) => c.id!);

/** Propose des lots de fiches à supprimer ; rien n'est effacé sans confirmation. */
export default function ContactCleanup({
  contacts,
  onClose,
  onDelete,
}: {
  contacts: Contact[];
  onClose: () => void;
  /** Sauvegarde, demande confirmation puis supprime. */
  onDelete: (contacts: Contact[]) => Promise<void>;
}) {
  const { nameFormat } = useSettings().settings.contacts;
  const [written, setWritten] = useState<Set<string> | null>(null);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useUnsavedWork(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await apiFetch("/api/contacts/correspondents");
      const { emails } = (await response.json()) as { emails: string[] };
      const addresses = new Set(emails);
      const lots = cleanupLots(contacts, addresses);
      setWritten(addresses);
      setChecked(new Set(idsOf([...lots.automatic, ...lots.duplicates])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inattendue");
    }
    // L'analyse se fait à l'ouverture, pas à chaque changement du carnet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const lots = useMemo(() => written && cleanupLots(contacts, written), [contacts, written]);
  const selection = contacts.filter((c) => checked.has(c.id!));

  const toggle = (targets: Contact[]) => {
    const ids = idsOf(targets);
    const all = ids.every((id) => checked.has(id));
    const next = new Set(checked);
    for (const id of ids) {
      if (all) next.delete(id);
      else next.add(id);
    }
    setChecked(next);
  };

  const row = (entry: ContactEntry) => {
    const on = entry.contacts.every((c) => checked.has(c.id!));
    return (
      <li key={entry.key}>
        <div
          onClick={() => toggle(entry.contacts)}
          className="flex min-h-[48px] cursor-pointer items-center gap-3 border-t px-4 py-1.5 [contain-intrinsic-size:auto_48px] [content-visibility:auto] hover:bg-subtle"
        >
          <Checkbox
            checked={on}
            label={`Supprimer ${entry.name}`}
            onToggle={() => toggle(entry.contacts)}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{entry.name}</span>
            <span className="block truncate text-xs text-muted">
              {entry.contacts.map((c) => c.email).join(", ")}
            </span>
          </span>
          {entry.contacts.length > 1 && (
            <span className="flex-none text-xs tabular-nums text-muted">
              {entry.contacts.length}
            </span>
          )}
        </div>
      </li>
    );
  };

  return (
    <Modal
      title="Faire le ménage"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button
            type="button"
            disabled={busy || !selection.length}
            onClick={async () => {
              setBusy(true);
              await onDelete(selection);
              setBusy(false);
            }}
            className={PRIMARY_BUTTON}
          >
            Sauvegarder puis supprimer ({selection.length})
          </button>
        </>
      }
    >
      {error ? (
        <div className="flex flex-col items-start gap-3 py-6 text-sm">
          <p>
            Vos messages envoyés n&apos;ont pas pu être lus ({error}). Sans eux, impossible de
            savoir à qui vous avez déjà écrit : rien n&apos;est proposé.
          </p>
          <button type="button" onClick={load} className={SECONDARY_BUTTON}>
            Réessayer
          </button>
        </div>
      ) : !lots ? (
        <div className="flex items-center gap-3 py-10 text-sm text-muted">
          <span className="h-5 w-5 flex-none animate-spin rounded-full border-b-2 border-t-2 border-accent-text" />
          Lecture de vos messages envoyés, pour mettre à l&apos;abri les personnes à qui vous
          avez écrit…
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="flex items-start gap-2.5 rounded-xl bg-subtle p-4 text-sm">
            <ShieldCheck size={19} className="mt-px flex-none text-accent-text" />
            <span>
              <strong className="font-semibold">
                {lots.kept.length} fiche{lots.kept.length > 1 ? "s" : ""} à l&apos;abri
              </strong>{" "}
              : vous leur avez déjà écrit, ou vous les avez classées ou complétées. Une sauvegarde
              du carnet entier est téléchargée avant toute suppression.
            </span>
          </p>
          {LOTS.map(({ key, title, text }) => {
            const lot = lots[key];
            if (!lot.length) return null;
            const count = lot.filter((c) => checked.has(c.id!)).length;
            return (
              <details key={key} className="group/lot overflow-hidden rounded-xl border">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-subtle [&::-webkit-details-marker]:hidden">
                  <span
                    // Cocher le lot ne doit pas aussi le déplier.
                    onClick={(e) => e.preventDefault()}
                    className="flex"
                  >
                    <Checkbox
                      checked={count === lot.length}
                      label={`Tout cocher : ${title}`}
                      onToggle={() => toggle(lot)}
                      className="relative before:absolute before:-inset-3"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-[13px] text-muted">{text}</span>
                  </span>
                  <span className="flex-none text-sm tabular-nums">
                    {count} / {lot.length}
                  </span>
                  <ChevronRight
                    size={18}
                    className="flex-none text-muted transition-transform group-open/lot:rotate-90"
                  />
                </summary>
                <ul className="max-h-[45vh] overflow-y-auto">
                  {toEntries(lot, nameFormat).map(row)}
                </ul>
              </details>
            );
          })}
          {contacts.length === lots.kept.length && (
            <p className="py-6 text-center text-sm text-muted">Rien à nettoyer.</p>
          )}
        </div>
      )}
    </Modal>
  );
}

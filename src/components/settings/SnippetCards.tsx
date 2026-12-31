"use client";

import { useState } from "react";
import { Plus, Trash2, WandSparkles } from "lucide-react";
import Modal from "@/components/Modal";
import MailConfirmModal from "@/components/mail/MailConfirmModal";
import { removeSnippet, saveDefaults, useSnippets } from "@/hooks/mail/useSnippets";
import { sanitizeForEditor } from "@/lib/mail/mailHtml";
import {
  NO_SIGNATURE,
  type SignatureChoice,
  type Snippet,
  type SnippetInput,
  type SnippetKind,
} from "@/lib/mail/snippets";
import type { SectionProps } from "./sections";
import SnippetModal from "./SnippetModal";
import {
  AccountDot,
  Card,
  Group,
  LINK_BUTTON,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Select,
} from "./ui";

const blank = (kind: SnippetKind, assisted = false): SnippetInput => ({
  kind,
  name: "",
  html: "",
  position: "above",
  subject: "",
  data: assisted ? {} : null,
});

/** Liste, modification et suppression, communes aux signatures et aux modèles. */
function useSnippetList(kind: SnippetKind, showToast: SectionProps["showToast"]) {
  const { status, snippets, defaults } = useSnippets();
  const [editing, setEditing] = useState<SnippetInput | null>(null);
  const [removing, setRemoving] = useState<Snippet | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await removeSnippet(removing.id);
      showToast("Supprimé");
      setRemoving(null);
    } catch {
      showToast("La suppression a échoué", "error");
    } finally {
      setBusy(false);
    }
  };

  const list = (empty: string, badges?: (s: Snippet) => React.ReactNode) => {
    const items = snippets.filter((s) => s.kind === kind);
    if (status === "error") {
      return <p className="text-sm text-red-500">La liste n&apos;a pas pu être chargée.</p>;
    }
    if (status !== "ready") return <p className="text-sm text-muted">Chargement…</p>;
    if (!items.length) return <p className="text-sm text-muted">{empty}</p>;
    return (
      <ul className="flex flex-col gap-3">
        {items.map((s) => (
          <li key={s.id} className="overflow-hidden rounded-xl border">
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1 py-1.5 pl-4 pr-1.5">
              <span className="min-w-0 flex-[1_1_180px] break-words text-sm font-semibold">
                {s.name}
              </span>
              {badges?.(s)}
              <button type="button" className={LINK_BUTTON} onClick={() => setEditing(s)}>
                Modifier
              </button>
              <button
                type="button"
                title="Supprimer"
                aria-label={`Supprimer ${s.name}`}
                onClick={() => setRemoving(s)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-red-500"
              >
                <Trash2 size={17} />
              </button>
            </div>
            <div
              inert
              className="rich-text max-h-[190px] overflow-hidden border-t bg-white px-4 py-3 text-sm text-gray-900"
              dangerouslySetInnerHTML={{
                __html: sanitizeForEditor(s.html) || "<em>Vide</em>",
              }}
            />
          </li>
        ))}
      </ul>
    );
  };

  const modals = (
    <>
      {editing && (
        <SnippetModal
          snippet={editing}
          onClose={() => setEditing(null)}
          showToast={showToast}
        />
      )}
      <MailConfirmModal
        isOpen={!!removing}
        title={kind === "signature" ? "Supprimer la signature" : "Supprimer le modèle"}
        message={`« ${removing?.name ?? ""} » sera supprimé définitivement.`}
        confirmLabel="Supprimer"
        destructive
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </>
  );

  return { ready: status === "ready", snippets, defaults, setEditing, list, modals };
}

function DefaultsModal({
  accounts,
  onClose,
  showToast,
}: Pick<SectionProps, "accounts" | "showToast"> & { onClose: () => void }) {
  const { snippets, defaults } = useSnippets();
  const [values, setValues] = useState(defaults);
  const [saving, setSaving] = useState(false);
  const choices = [
    { value: "", label: "Aucune signature" },
    ...snippets
      .filter((s) => s.kind === "signature")
      .map((s) => ({ value: s.id, label: s.name })),
  ];
  const known = (id: string) => (choices.some((c) => c.value === id) ? id : "");

  const save = async () => {
    setSaving(true);
    try {
      await saveDefaults(values);
      showToast("Signatures par défaut enregistrées");
      onClose();
    } catch {
      showToast("L'enregistrement a échoué", "error");
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Signatures par défaut"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="button" disabled={saving} onClick={save} className={PRIMARY_BUTTON}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {accounts.map((a) => {
          const choice = values[a.id] ?? NO_SIGNATURE;
          const change = (patch: Partial<SignatureChoice>) =>
            setValues((v) => ({ ...v, [a.id]: { ...(v[a.id] ?? NO_SIGNATURE), ...patch } }));
          return (
            <Group key={a.id} title={a.displayName} hint={a.email}>
              <div className="flex flex-wrap gap-4">
                <Select
                  label="Nouveau message"
                  value={known(choice.compose)}
                  choices={choices}
                  onChange={(compose) => change({ compose })}
                />
                <Select
                  label="Réponse et transfert"
                  value={known(choice.reply)}
                  choices={choices}
                  onChange={(reply) => change({ reply })}
                />
              </div>
            </Group>
          );
        })}
      </div>
    </Modal>
  );
}

export function SignaturesCard({
  accounts,
  showToast,
}: Pick<SectionProps, "accounts" | "showToast">) {
  const { ready, defaults, setEditing, list, modals } = useSnippetList("signature", showToast);
  const [choosing, setChoosing] = useState(false);

  const badges = (s: Snippet) =>
    accounts
      .filter((a) => [defaults[a.id]?.compose, defaults[a.id]?.reply].includes(s.id))
      .map((a) => (
        <span
          key={a.id}
          title={`Signature par défaut de ${a.email}`}
          className="flex max-w-full items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-xs"
        >
          <AccountDot color={a.color} />
          <span className="truncate">{a.email}</span>
        </span>
      ));

  return (
    <Card title="Signatures" description="Créer, modifier et choisir celle de chaque boîte">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => setEditing(blank("signature"))}
          className={PRIMARY_BUTTON}
        >
          <Plus size={17} />
          Ajouter une signature
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => setEditing(blank("signature", true))}
          className={SECONDARY_BUTTON}
        >
          <WandSparkles size={17} />
          Créer avec l&apos;assistant
        </button>
        <button
          type="button"
          disabled={!ready || !accounts.length}
          onClick={() => setChoosing(true)}
          className={SECONDARY_BUTTON}
        >
          Signatures par défaut
        </button>
      </div>
      {list("Aucune signature pour le moment.", badges)}
      {modals}
      {choosing && (
        <DefaultsModal
          accounts={accounts}
          showToast={showToast}
          onClose={() => setChoosing(false)}
        />
      )}
    </Card>
  );
}

export function TemplatesCard({ showToast }: Pick<SectionProps, "showToast">) {
  const { ready, setEditing, list, modals } = useSnippetList("template", showToast);
  return (
    <Card title="Modèles" description="Textes prêts à insérer dans un message">
      <button
        type="button"
        disabled={!ready}
        onClick={() => setEditing(blank("template"))}
        className={PRIMARY_BUTTON}
      >
        <Plus size={17} />
        Ajouter un modèle
      </button>
      {list("Aucun modèle. Pendant la rédaction, le bouton « Modèles » les insère.")}
      {modals}
    </Card>
  );
}

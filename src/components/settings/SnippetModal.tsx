"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Code2 } from "lucide-react";
import Modal from "@/components/Modal";
import RichToolbar from "@/components/mail/RichToolbar";
import SignatureAssistant from "@/components/mail/SignatureAssistant";
import { saveSnippet } from "@/hooks/mail/useSnippets";
import { useRichText } from "@/hooks/mail/useRichText";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { sanitizeForEditor } from "@/lib/mail/mailHtml";
import { privateImages, type SnippetInput } from "@/lib/mail/snippets";
import type { SectionProps } from "./sections";
import { FIELD, PRIMARY_BUTTON, SECONDARY_BUTTON, Select } from "./ui";

const LABEL = "flex flex-col gap-1.5 text-sm font-semibold";

function SourceModal({
  html,
  onClose,
  onApply,
}: {
  html: string;
  onClose: () => void;
  onApply: (html: string) => void;
}) {
  const [value, setValue] = useState(html);
  return (
    <Modal
      title="Code source"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="button" onClick={() => onApply(value)} className={PRIMARY_BUTTON}>
            Appliquer
          </button>
        </>
      }
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label="Code HTML"
        spellCheck={false}
        rows={16}
        className={`${FIELD} w-full py-3 font-mono text-xs leading-relaxed`}
      />
    </Modal>
  );
}

/** Fiche d'une signature ou d'un modèle de message. */
export default function SnippetModal({
  snippet,
  onClose,
  showToast,
}: {
  snippet: SnippetInput;
  onClose: () => void;
  showToast: SectionProps["showToast"];
}) {
  useUnsavedWork(true);
  const isSignature = snippet.kind === "signature";
  const [values, setValues] = useState(snippet);
  const [saving, setSaving] = useState(false);
  const [source, setSource] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const patch = useCallback(
    (next: Partial<SnippetInput>) => setValues((v) => ({ ...v, ...next })),
    []
  );
  const onEdit = useCallback((html: string) => patch({ html }), [patch]);
  const onError = useCallback((message: string) => showToast(message, "error"), [showToast]);
  const rich = useRichText(editorRef, onEdit, onError);

  const assisted = values.data !== null;
  const write = (html: string) => {
    if (editorRef.current) editorRef.current.innerHTML = html;
    patch({ html });
  };
  useEffect(() => {
    if (!assisted && editorRef.current) {
      editorRef.current.innerHTML = sanitizeForEditor(values.html);
    }
    // Seulement au montage de l'éditeur : ensuite, il fait foi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assisted]);

  const hidden = privateImages(values.html).length;

  const save = async () => {
    if (!values.name.trim()) return showToast("Donnez un nom", "error");
    setSaving(true);
    try {
      await saveSnippet({ ...values, html: sanitizeForEditor(values.html) });
      showToast(isSignature ? "Signature enregistrée" : "Modèle enregistré");
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Enregistrement impossible", "error");
      setSaving(false);
    }
  };

  const title = isSignature
    ? values.id
      ? "Modifier la signature"
      : "Nouvelle signature"
    : values.id
      ? "Modifier le modèle"
      : "Nouveau modèle";

  return (
    <Modal
      title={title}
      width="sm:max-w-3xl"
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
      <div className="flex flex-col gap-4">
        <label className={LABEL}>
          Nom
          <input
            type="text"
            value={values.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder={isSignature ? "Signature professionnelle" : "Relance de devis"}
            maxLength={120}
            className={FIELD}
          />
        </label>
        {!isSignature && (
          <label className={LABEL}>
            Objet proposé
            <input
              type="text"
              value={values.subject}
              onChange={(e) => patch({ subject: e.target.value })}
              placeholder="Facultatif"
              className={FIELD}
            />
          </label>
        )}

        {hidden > 0 && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-[10px] border border-amber-500 px-4 py-3 text-sm leading-normal"
          >
            <AlertTriangle size={18} className="mt-0.5 flex-none text-amber-500" />
            <span>
              {hidden > 1 ? `${hidden} images ne s'afficheront` : "Une image ne s'affichera"}{" "}
              pas chez vos destinataires : elle{hidden > 1 ? "s sont réservées" : " est réservée"} à
              votre ancien webmail. Cliquez sur l&apos;image puis « Remplacer », ou
              copiez-la depuis un message reçu et collez-la ici.
            </span>
          </div>
        )}

        {assisted ? (
          <>
            <SignatureAssistant
              data={values.data ?? {}}
              onChange={(html, data) => patch({ html, data })}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">Aperçu</span>
              <div
                className="overflow-x-auto rounded-[10px] border bg-white p-4 text-sm text-gray-900"
                dangerouslySetInnerHTML={{ __html: sanitizeForEditor(values.html) }}
              />
            </div>
            <button
              type="button"
              onClick={() => patch({ data: null })}
              className={SECONDARY_BUTTON}
            >
              Modifier librement
            </button>
          </>
        ) : (
          <div className="overflow-clip rounded-[10px] border">
            <RichToolbar rich={rich}>
              <button
                type="button"
                onClick={() => setSource(true)}
                className="flex h-9 flex-none items-center gap-2 rounded-lg px-2.5 text-[13px] hover:bg-subtle"
              >
                <Code2 size={17} />
                Code source
              </button>
            </RichToolbar>
            <div
              ref={editorRef}
              contentEditable
              role="textbox"
              aria-multiline="true"
              aria-label={isSignature ? "Signature" : "Texte du modèle"}
              spellCheck
              lang="fr"
              suppressContentEditableWarning
              onInput={(e) => onEdit(e.currentTarget.innerHTML)}
              {...rich.editorProps}
              className="rich-text min-h-[200px] overflow-x-auto bg-white p-4 text-[15px] leading-relaxed text-gray-900 outline-none"
            />
          </div>
        )}

        {isSignature && (
          <Select
            label="Position dans une réponse"
            value={values.position}
            choices={[
              { value: "above", label: "Au-dessus du message cité" },
              { value: "below", label: "Au-dessous du message cité" },
            ]}
            onChange={(position) => patch({ position })}
          />
        )}
      </div>

      {source && (
        <SourceModal
          html={values.html}
          onClose={() => setSource(false)}
          onApply={(html) => {
            write(sanitizeForEditor(html));
            setSource(false);
          }}
        />
      )}
    </Modal>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@headlessui/react";
import {
  ArrowLeft,
  Send,
  Paperclip,
  Bold,
  Italic,
  Underline,
  List,
  Link2,
  Trash2,
  FileText,
  Forward,
  Sparkles,
  Loader2,
  Check,
} from "lucide-react";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import type { ComposeDraft } from "@/types/mail";
import { apiJson } from "@/lib/mail/apiClient";
import { addMissingContacts } from "@/lib/contacts";
import { MAX_ATTACHMENTS_BYTES, MAX_ATTACHMENTS_MB } from "@/lib/mail/constants";
import { sanitizeForEditor } from "@/lib/mail/mailHtml";
import {
  htmlToPlainText,
  isValidEmail,
  mentionsAttachment,
  parseAddressList,
  plainTextToHtml,
} from "@/lib/mail/text";


function stripSignature(html: string): string {
  return html.replace(
    /(?:<br data-mail-sig-sep="1">)*<div data-mail-sig="1">[\s\S]*<\/div>\s*$/i,
    ""
  );
}

function applySignature(html: string, signature: string): string {
  const base = stripSignature(html ?? "");
  if (!signature) return base;
  return `${base}<br data-mail-sig-sep="1"><br data-mail-sig-sep="1"><div data-mail-sig="1">${sanitizeForEditor(signature)}</div>`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r = String(reader.result);
      resolve(r.includes(",") ? r.split(",")[1] : r);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** Contenu saisi, hors signature et expéditeur : sert à savoir s'il a changé. */
function fingerprint(d: ComposeDraft): string {
  return JSON.stringify([d.to, d.cc, d.bcc, d.subject, stripSignature(d.body)]);
}

export default function MailComposeModal() {
  const {
    composeDraft,
    updateDraft,
    closeCompose,
    accounts,
    showToast,
    reloadMessages,
    saveDraft,
    discardDraft,
  } = useMail();

  const { mail, ai, contacts } = useSettings().settings;

  useUnsavedWork(!!composeDraft);

  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initedRef = useRef(false);
  const initialRef = useRef("");
  const prevAccountRef = useRef<string | null>(null);
  const [editorReady, setEditorReady] = useState(false);

  // Callback ref stable : signale quand l'éditeur contentEditable est monté
  // (déclenche l'effet d'initialisation une fois le DOM disponible).
  const attachEditor = useCallback((node: HTMLDivElement | null) => {
    editorRef.current = node;
    setEditorReady(!!node);
  }, []);

  // Initialisation de l'éditeur + insertion/mise à jour de la signature
  // quand l'expéditeur change. Robuste au timing : on attend que l'éditeur soit
  // monté ET que les comptes (donc la signature) soient chargés avant d'initialiser
  // (l'effet est re-déclenché via `editorReady` et `accounts`).
  useEffect(() => {
    if (!composeDraft) {
      initedRef.current = false;
      prevAccountRef.current = null;
      return;
    }
    const el = editorRef.current;
    if (!el) return; // éditeur pas encore monté → re-déclenché par editorReady
    const acc = composeDraft.accountId;
    const signature = accounts.find((a) => a.id === acc)?.signature ?? "";

    if (!initedRef.current) {
      if (accounts.length === 0) return; // attendre la signature du compte
      initedRef.current = true;
      prevAccountRef.current = acc;
      el.innerHTML = applySignature(sanitizeForEditor(composeDraft.body), signature);
      const body = el.innerHTML;
      initialRef.current = fingerprint({ ...composeDraft, body });
      setShowCc(!!composeDraft.cc);
      setShowBcc(!!composeDraft.bcc);
      updateDraft({ body });
      return;
    }
    if (prevAccountRef.current !== acc) {
      prevAccountRef.current = acc;
      el.innerHTML = applySignature(el.innerHTML, signature);
      updateDraft({ body: el.innerHTML });
    }
  }, [composeDraft, accounts, editorReady, updateDraft]);

  if (!composeDraft) return null;

  const inputClass =
    "min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-ink placeholder-muted outline-none";

  const exec = (command: string, value?: string) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
    if (editorRef.current) updateDraft({ body: editorRef.current.innerHTML });
  };

  const isDirty =
    files.length > 0 || fingerprint(composeDraft) !== initialRef.current;

  const reset = () => {
    setFiles([]);
    setAiResult(null);
    closeCompose();
  };

  /** Enregistre un brouillon. Les fichiers joints ne peuvent pas l'être. */
  const storeDraft = async () => {
    if (
      files.length > 0 &&
      !window.confirm(
        "Les fichiers joints ne sont pas conservés dans les brouillons : il faudra les ajouter de nouveau. Enregistrer sans eux ?"
      )
    ) {
      return;
    }
    setSavingDraft(true);
    try {
      if (await saveDraft()) reset();
    } finally {
      setSavingDraft(false);
    }
  };

  /** Fermer (croix, Échap, clic à côté) ne perd jamais un texte commencé. */
  const handleClose = () => {
    if (sending || savingDraft) return;
    if (isDirty) storeDraft();
    else reset();
  };

  const handleDiscard = () => {
    if (isDirty && !window.confirm("Abandonner ce message sans l'enregistrer ?")) return;
    reset();
  };

  const addFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  };

  const removeFile = (index: number) =>
    setFiles((prev) => prev.filter((_, i) => i !== index));

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  const tooLarge = totalSize > MAX_ATTACHMENTS_BYTES;
  const forwarded = composeDraft.forwardAttachments ?? [];

  const handleSend = async () => {
    const recipients = [composeDraft.to, composeDraft.cc, composeDraft.bcc].flatMap(
      parseAddressList
    );
    if (!recipients.length) {
      showToast("Veuillez renseigner au moins un destinataire", "error");
      return;
    }
    const wrong = recipients.find((r) => !isValidEmail(r.email));
    if (wrong) {
      showToast(`Adresse invalide : ${wrong.email}`, "error");
      return;
    }
    if (tooLarge) {
      showToast(
        `Pièces jointes trop volumineuses (${MAX_ATTACHMENTS_MB} Mo maximum au total)`,
        "error"
      );
      return;
    }
    if (
      mail.attachmentReminder &&
      !files.length &&
      !forwarded.length &&
      mentionsAttachment(htmlToPlainText(composeDraft.body)) &&
      !window.confirm(
        "Le message parle d'une pièce jointe, mais aucun fichier n'est joint. Envoyer quand même ?"
      )
    ) {
      return;
    }
    setSending(true);
    try {
      const attachments = await Promise.all(
        files.map(async (f) => ({
          filename: f.name,
          contentType: f.type || "application/octet-stream",
          contentBase64: await fileToBase64(f),
        }))
      );

      await apiJson("/api/mail/send", {
        accountId: composeDraft.accountId,
        to: composeDraft.to,
        cc: composeDraft.cc,
        bcc: composeDraft.bcc,
        subject: composeDraft.subject,
        content: composeDraft.body,
        replyToMessageId: composeDraft.replyToMessageId,
        forwardMessageId: composeDraft.forwardMessageId,
        attachments,
      });
      reset();
      showToast("Message envoyé");
      if (composeDraft.draftMessageId) {
        await discardDraft(composeDraft.draftMessageId);
      }
      reloadMessages();
      if (contacts.autoAdd) {
        // Le message est parti : un échec ici ne doit pas laisser croire l'inverse.
        addMissingContacts(recipients).catch((error) =>
          console.error("Ajout aux contacts échoué:", error)
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Erreur lors de l'envoi",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const runAiAction = async (action: "translate" | "correct" | "rephrase") => {
    const el = editorRef.current;
    if (!el) return;
    const userHtml = stripSignature(el.innerHTML);
    const text = htmlToPlainText(userHtml);
    if (!text) {
      showToast("Aucun texte à traiter", "error");
      return;
    }
    setAiLoading(true);
    setAiResult(null);
    try {
      const { result } = await apiJson<{ result: string }>("/api/mail/ai", {
        text,
        action,
        targetLang: ai.targetLang,
      });
      setAiResult(result);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Erreur de l'assistant IA",
        "error"
      );
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiResult = () => {
    const el = editorRef.current;
    if (!el || aiResult == null) return;
    const full = el.innerHTML;
    const userHtml = stripSignature(full);
    const sigHtml = full.slice(userHtml.length);
    el.innerHTML = plainTextToHtml(aiResult) + sigHtml;
    updateDraft({ body: el.innerHTML });
    setAiResult(null);
  };

  const toolbarBtn =
    "flex h-9 w-9 flex-none items-center justify-center rounded-lg hover:bg-subtle";

  const line = (label: string, content: React.ReactNode, extra?: React.ReactNode) => (
    <div className="flex items-center gap-3 border-b px-4 sm:px-6">
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <span className="w-12 flex-none text-sm text-muted">{label}</span>
        {content}
      </label>
      {extra}
    </div>
  );

  const addressInput = (field: "to" | "cc" | "bcc", placeholder?: string) => (
    <input
      type="text"
      value={composeDraft[field]}
      onChange={(e) => updateDraft({ [field]: e.target.value })}
      placeholder={placeholder}
      spellCheck={false}
      className={inputClass}
    />
  );

  const tool = (title: string, icon: React.ReactNode, onClick: () => void) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={toolbarBtn}
    >
      {icon}
    </button>
  );

  const attachment = (
    key: string,
    icon: React.ReactNode,
    label: string,
    size: string,
    onRemove: () => void
  ) => (
    <div
      key={key}
      className="flex items-center gap-2 rounded-[10px] border py-1 pl-3 pr-1 text-sm"
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="flex-none text-xs text-muted">{size}</span>
      <button
        type="button"
        title="Retirer"
        aria-label={`Retirer ${label}`}
        onClick={onRemove}
        className={toolbarBtn}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );

  const aiActions = [
    { action: "correct", label: "Corriger l'orthographe" },
    { action: "rephrase", label: "Reformuler" },
    { action: "translate", label: `Traduire en ${ai.targetLang}` },
  ] as const;

  return (
    <Dialog open onClose={handleClose} className="relative z-[100]">
      {/* Pleine page : sur ordinateur, la barre des applications reste visible. */}
      <div className="fixed inset-0 flex md:left-[76px]">
        <Dialog.Panel className="flex h-[100dvh] w-full flex-col bg-surface pt-safe text-ink">
          <header className="flex min-h-[60px] flex-none items-center gap-2 border-b px-2 sm:px-4">
            <button
              type="button"
              onClick={handleClose}
              title="Fermer (le texte commencé est enregistré en brouillon)"
              aria-label="Fermer"
              className="flex h-11 w-11 flex-none items-center justify-center rounded-lg hover:bg-subtle"
            >
              <ArrowLeft size={20} />
            </button>
            {/* Sur téléphone, les boutons prennent toute la place du titre. */}
            <span className="flex-1 sm:hidden" />
            <Dialog.Title className="sr-only min-w-0 truncate font-title text-lg font-semibold sm:not-sr-only sm:flex-1 sm:truncate">
              {composeDraft.subject || "Nouveau courriel"}
            </Dialog.Title>
            <button
              type="button"
              onClick={handleDiscard}
              title="Abandonner"
              aria-label="Abandonner"
              className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-red-500"
            >
              <Trash2 size={18} />
            </button>
            <button
              type="button"
              onClick={storeDraft}
              disabled={savingDraft || sending}
              title="Enregistrer comme brouillon"
              aria-label="Enregistrer comme brouillon"
              className="flex min-h-[44px] flex-none items-center gap-2 rounded-[10px] px-3 text-sm font-medium hover:bg-subtle disabled:opacity-50"
            >
              <FileText size={18} />
              <span className="hidden sm:inline">
                {savingDraft ? "Enregistrement…" : "Brouillon"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="flex min-h-[44px] flex-none items-center gap-2 rounded-[10px] bg-accent px-[18px] text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50"
            >
              <Send size={17} />
              {sending ? "Envoi…" : "Envoyer"}
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            <div className="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
              {line(
                "De",
                <select
                  value={composeDraft.accountId}
                  onChange={(e) => updateDraft({ accountId: e.target.value })}
                  className={`${inputClass} [&>option]:bg-surface`}
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.displayName} &lt;{account.email}&gt;
                    </option>
                  ))}
                </select>
              )}
              {line(
                "À",
                addressInput("to", "destinataire@exemple.com"),
                <span className="flex flex-none text-[13px] font-medium text-muted">
                  {!showCc && (
                    <button
                      type="button"
                      onClick={() => setShowCc(true)}
                      className="min-h-[40px] rounded-lg px-2 hover:bg-subtle"
                    >
                      Cc
                    </button>
                  )}
                  {!showBcc && (
                    <button
                      type="button"
                      onClick={() => setShowBcc(true)}
                      className="min-h-[40px] rounded-lg px-2 hover:bg-subtle"
                    >
                      Cci
                    </button>
                  )}
                </span>
              )}
              {showCc && line("Cc", addressInput("cc"))}
              {showBcc && line("Cci", addressInput("bcc"))}
              {line(
                "Objet",
                <input
                  type="text"
                  value={composeDraft.subject}
                  onChange={(e) => updateDraft({ subject: e.target.value })}
                  placeholder="Objet du message"
                  spellCheck
                  lang="fr"
                  className={`${inputClass} font-medium`}
                />
              )}

              <div
                role="toolbar"
                aria-label="Mise en forme"
                className="sticky top-0 z-10 flex flex-none items-center gap-0.5 overflow-x-auto border-b bg-surface px-2 py-1 sm:px-4"
              >
                {tool("Gras", <Bold size={17} />, () => exec("bold"))}
                {tool("Italique", <Italic size={17} />, () => exec("italic"))}
                {tool("Souligné", <Underline size={17} />, () => exec("underline"))}
                {tool("Liste à puces", <List size={17} />, () =>
                  exec("insertUnorderedList")
                )}
                {tool("Insérer un lien", <Link2 size={17} />, () => {
                  const url = window.prompt("URL du lien :", "https://");
                  if (url) exec("createLink", url);
                })}
                <span className="mx-1 h-5 w-px flex-none bg-line" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-9 flex-none items-center gap-2 rounded-lg px-2.5 text-sm hover:bg-subtle"
                >
                  <Paperclip size={17} />
                  Joindre
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>

              {(files.length > 0 || forwarded.length > 0) && (
                <div className="flex max-w-[620px] flex-col gap-1.5 px-4 pt-4 sm:px-6">
                  {forwarded.length > 0 &&
                    attachment(
                      "origine",
                      <Forward size={15} className="flex-none text-muted" />,
                      `Du message d'origine : ${forwarded.map((a) => a.filename).join(", ")}`,
                      "",
                      () =>
                        updateDraft({
                          forwardMessageId: undefined,
                          forwardAttachments: undefined,
                        })
                    )}
                  {files.map((f, i) =>
                    attachment(
                      `${f.name}-${i}`,
                      <Paperclip size={15} className="flex-none text-muted" />,
                      f.name,
                      formatBytes(f.size),
                      () => removeFile(i)
                    )
                  )}
                  {files.length > 0 && (
                    <p className={`text-xs ${tooLarge ? "text-red-500" : "text-muted"}`}>
                      Total : {formatBytes(totalSize)} sur {MAX_ATTACHMENTS_MB} Mo
                    </p>
                  )}
                </div>
              )}

              {/* Éditeur enrichi (contentEditable), signature pré-insérée */}
              <div
                ref={attachEditor}
                contentEditable
                role="textbox"
                aria-multiline="true"
                aria-label="Message"
                spellCheck
                lang="fr"
                suppressContentEditableWarning
                onInput={(e) => updateDraft({ body: e.currentTarget.innerHTML })}
                className="min-h-[240px] w-full flex-1 px-4 py-5 text-[15px] leading-relaxed outline-none sm:px-6"
              />
            </div>

            {ai.enabled && (
              <aside
                aria-label="Assistant IA"
                className="flex flex-none flex-col gap-2 border-t p-4 lg:w-[300px] lg:overflow-y-auto lg:border-l lg:border-t-0 lg:p-5"
              >
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  {aiLoading ? (
                    <Loader2 size={17} className="animate-spin text-accent-text" />
                  ) : (
                    <Sparkles size={17} className="text-accent-text" />
                  )}
                  Assistant IA
                </h3>
                <div className="flex flex-wrap gap-2 lg:flex-col">
                  {aiActions.map(({ action, label }) => (
                    <button
                      key={action}
                      type="button"
                      disabled={aiLoading}
                      onClick={() => runAiAction(action)}
                      className="min-h-[42px] rounded-[10px] border px-3.5 text-left text-sm hover:bg-subtle disabled:opacity-50"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {aiResult !== null && (
                  <div className="rounded-xl bg-accent-soft p-3.5">
                    <div className="whitespace-pre-wrap text-sm">{aiResult}</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={applyAiResult}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-strong"
                      >
                        <Check size={15} />
                        Remplacer le texte
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiResult(null)}
                        className="min-h-[38px] rounded-lg px-3 text-[13px] font-medium hover:bg-subtle"
                      >
                        Ignorer
                      </button>
                    </div>
                  </div>
                )}
              </aside>
            )}
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}

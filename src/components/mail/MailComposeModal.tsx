"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  ArrowLeft,
  Send,
  Paperclip,
  Trash2,
  FileText,
  Forward,
  Sparkles,
  Loader2,
  Check,
  LayoutTemplate,
  Mic,
  Square,
  Undo2,
} from "lucide-react";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { useOutbox } from "@/hooks/mail/useOutbox";
import { useDictation } from "@/hooks/mail/useDictation";
import { useRichText } from "@/hooks/mail/useRichText";
import { pressToken } from "@/lib/shortcuts";
import { saveSnippet, useSnippets } from "@/hooks/mail/useSnippets";
import type { ComposeDraft } from "@/types/mail";
import { rewriteHtml, type AiAction, type Rewrite } from "@/lib/mail/aiClient";
import { apiJson } from "@/lib/mail/apiClient";
import { addMissingContacts } from "@/lib/contacts";
import { joinDictation, spokenPunctuation } from "@/lib/mail/dictation";
import { MAX_ATTACHMENTS_BYTES, MAX_ATTACHMENTS_MB } from "@/lib/mail/constants";
import { sanitizeForEditor } from "@/lib/mail/mailHtml";
import {
  currentSignature,
  placeSignature,
  replaceWritten,
  withoutSignature,
  writtenHtml,
} from "@/lib/mail/signature";
import { privateImages, type Snippet } from "@/lib/mail/snippets";
import { textStyle } from "@/lib/settings";
import {
  htmlToPlainText,
  isValidEmail,
  mentionsAttachment,
  parseAddressList,
} from "@/lib/mail/text";
import AiCorrections, { correctionKeys } from "./AiCorrections";
import RichToolbar from "./RichToolbar";
import SelectMenu from "@/components/SelectMenu";
import { askConfirm, askText, showNotice } from "@/lib/dialogs";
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
function fingerprint(d: ComposeDraft, editor: HTMLElement): string {
  return JSON.stringify([d.to, d.cc, d.bcc, d.subject, withoutSignature(editor)]);
}

/** Message prêt à partir, avec de quoi le rouvrir. */
interface Outgoing {
  draft: ComposeDraft;
  files: File[];
  recipients: ReturnType<typeof parseAddressList>;
}

export default function MailComposeModal() {
  const {
    composeDraft,
    openCompose,
    updateDraft,
    closeCompose,
    accounts,
    showToast,
    reloadMessages,
    saveDraft,
    discardDraft,
  } = useMail();

  const { general, mail, ai, contacts } = useSettings().settings;

  useUnsavedWork(!!composeDraft);

  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<Rewrite | null>(null);
  /** Corrections refusées dans la proposition affichée. */
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());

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

  const { status, snippets, defaults } = useSnippets();
  // En cas d'échec de lecture, on écrit sans signature plutôt que d'attendre.
  const signaturesKnown = status === "ready" || status === "error";
  const signatures = snippets.filter((x) => x.kind === "signature");
  const templates = snippets.filter((x) => x.kind === "template");
  /** Signature affichée ("" : aucune). */
  const [signatureId, setSignatureId] = useState("");

  const onEdit = useCallback((body: string) => updateDraft({ body }), [updateDraft]);
  const onError = useCallback((m: string) => showToast(m, "error"), [showToast]);
  const rich = useRichText(editorRef, onEdit, onError);

  const dictation = useDictation({
    active: !!composeDraft && !sending,
    lang: ai.dictationLang,
    onText: (heard) => {
      const text = joinDictation(rich.textBefore(), spokenPunctuation(heard, ai.dictationLang));
      text.split("\n").forEach((line, i) => {
        if (i) rich.exec("insertParagraph");
        if (line) rich.exec("insertText", line);
      });
    },
    onError,
  });

  /** Signature par défaut d'une boîte, pour ce type de message. */
  const defaultSignature = (accountId: string, draft: ComposeDraft): string => {
    const reply =
      !!draft.replyToMessageId || !!draft.forwardWhole || draft.body.includes("data-mail-quote");
    const id = defaults[accountId]?.[reply ? "reply" : "compose"] ?? "";
    return signatures.some((x) => x.id === id) ? id : "";
  };

  const showSignature = (id: string) => {
    const el = editorRef.current;
    if (!el) return;
    const signature = signatures.find((x) => x.id === id) ?? null;
    placeSignature(el, signature, sanitizeForEditor(signature?.html ?? ""));
    setSignatureId(signature?.id ?? "");
    updateDraft({ body: el.innerHTML });
  };

  // Prépare l'éditeur une fois monté et les signatures connues, puis change de
  // signature avec l'expéditeur, sauf si une autre a été choisie à la main.
  useEffect(() => {
    if (!composeDraft) {
      initedRef.current = false;
      prevAccountRef.current = null;
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    const acc = composeDraft.accountId;

    if (!initedRef.current) {
      if (!composeDraft.keepBody && !signaturesKnown) return;
      initedRef.current = true;
      prevAccountRef.current = acc;
      el.innerHTML = sanitizeForEditor(composeDraft.body);
      if (composeDraft.keepBody) setSignatureId(currentSignature(el));
      else showSignature(defaultSignature(acc, composeDraft));
      // Un envoi annulé n'est enregistré nulle part : fermer doit le garder.
      initialRef.current = restoredRef.current ? "" : fingerprint(composeDraft, el);
      restoredRef.current = false;
      setShowCc(!!composeDraft.cc);
      setShowBcc(!!composeDraft.bcc);
      updateDraft({ body: el.innerHTML });
      return;
    }
    const previous = prevAccountRef.current;
    if (previous && previous !== acc) {
      prevAccountRef.current = acc;
      if (signatureId === defaultSignature(previous, composeDraft)) {
        showSignature(defaultSignature(acc, composeDraft));
      }
    }
    // Les fonctions lues ici ne dépendent que des valeurs listées.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composeDraft, signaturesKnown, editorReady, updateDraft]);

  /** Envoie pour de bon. Lève en cas d'échec. */
  const post = async ({ draft, files, recipients }: Outgoing) => {
    const attachments = await Promise.all(
      files.map(async (f) => ({
        filename: f.name,
        contentType: f.type || "application/octet-stream",
        contentBase64: await fileToBase64(f),
      }))
    );
    const style = mail.format === "text" ? "" : textStyle(mail);
    await apiJson("/api/mail/send", {
      accountId: draft.accountId,
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      subject: draft.subject,
      content: style ? `<div style="${style}">${draft.body}</div>` : draft.body,
      format: mail.format,
      replyToMessageId: draft.replyToMessageId,
      forwardMessageId: draft.forwardMessageId,
      forwardWhole: draft.forwardWhole,
      attachments,
    });
    showToast("Message envoyé");
    if (contacts.autoAdd) {
      // Le message est parti : un échec ici ne doit pas laisser croire l'inverse.
      addMissingContacts(recipients).catch((error) =>
        console.error("Ajout aux contacts échoué:", error)
      );
    }
    if (draft.draftMessageId) await discardDraft(draft.draftMessageId);
    reloadMessages();
  };

  /** Message annulé pendant qu'un autre est ouvert : il reviendra après lui. */
  const [waiting, setWaiting] = useState<Outgoing | null>(null);
  const restoredRef = useRef(false);
  const reopen = ({ draft, files }: Outgoing) => {
    restoredRef.current = true;
    setFiles(files);
    openCompose({ ...draft, keepBody: true });
  };
  useEffect(() => {
    if (!waiting || composeDraft) return;
    setWaiting(null);
    reopen(waiting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, composeDraft]);

  const outbox = useOutbox<Outgoing>(async (job, unmounted) => {
    try {
      await post(job);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Erreur lors de l'envoi";
      if (!unmounted()) {
        showToast(`Message non envoyé : ${reason}`, "error");
        setWaiting(job);
        return;
      }
      // La page du courrier est fermée : le message est gardé en brouillon.
      const kept = await saveDraft(job.draft);
      showNotice(
        "Message non envoyé",
        `« ${job.draft.subject || "(sans objet)"} » n'a pas pu être envoyé : ${reason}.` +
          (kept ? " Il est dans vos brouillons." : "")
      );
    }
  });

  const undoSend = () => {
    const job = outbox.cancel();
    if (!job) return;
    if (composeDraft) {
      showToast("Envoi annulé : le message se rouvrira après celui-ci");
    }
    setWaiting(job);
  };

  const outboxBar = (outbox.left !== null || outbox.sending) && (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(150px+env(safe-area-inset-bottom))] z-[115] mx-auto flex min-h-[52px] max-w-[420px] items-center gap-2 rounded-xl bg-accent py-1.5 pl-4 pr-2 text-sm text-white shadow-2xl md:bottom-5"
    >
      <span className="flex-1 whitespace-nowrap font-medium">
        {outbox.left !== null ? `Envoi dans ${outbox.left} s` : "Envoi…"}
      </span>
      {outbox.left !== null && (
        <>
          <button
            type="button"
            onClick={outbox.sendNow}
            className="min-h-[40px] whitespace-nowrap rounded-lg px-2 hover:bg-accent-strong sm:px-3 focus-visible:outline-white"
          >
            Envoyer<span className="hidden sm:inline"> maintenant</span>
          </button>
          <button
            type="button"
            onClick={undoSend}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white px-3 font-semibold text-gray-900 hover:bg-gray-200"
          >
            <Undo2 size={16} />
            Annuler
          </button>
        </>
      )}
    </div>
  );

  if (!composeDraft) return outboxBar || null;

  const inputClass =
    "min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-ink placeholder-muted outline-none";

  const isDirty = () =>
    files.length > 0 ||
    (!!editorRef.current &&
      fingerprint(composeDraft, editorRef.current) !== initialRef.current);

  const reset = () => {
    setFiles([]);
    setAiResult(null);
    closeCompose();
  };

  /** Enregistre un brouillon. Les fichiers joints ne peuvent pas l'être. */
  const storeDraft = async () => {
    if (
      files.length > 0 &&
      !(await askConfirm({
        title: "Enregistrer sans les fichiers joints ?",
        confirmLabel: "Enregistrer",
      }))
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
    if (isDirty()) storeDraft();
    else reset();
  };

  const handleDiscard = async () => {
    if (
      isDirty() &&
      !(await askConfirm({
        title: "Abandonner ce message ?",
        confirmLabel: "Abandonner",
        destructive: true,
      }))
    ) {
      return;
    }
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
      !(await askConfirm({
        title: "Envoyer sans pièce jointe ?",
        confirmLabel: "Envoyer quand même",
      }))
    ) {
      return;
    }
    if (
      mail.format !== "text" &&
      privateImages(editorRef.current?.innerHTML ?? "").length &&
      !(await askConfirm({
        title: "Une image ne s'affichera pas chez vos destinataires",
        confirmLabel: "Envoyer quand même",
      }))
    ) {
      return;
    }
    const job: Outgoing = { draft: composeDraft, files, recipients };
    if (mail.sendDelay) {
      reset();
      outbox.schedule(job, mail.sendDelay);
      return;
    }
    setSending(true);
    try {
      await post(job);
      reset();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Erreur lors de l'envoi",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const insertTemplate = (template: Snippet) => {
    // Une fois le menu fermé : il rend d'abord le curseur à son bouton.
    setTimeout(() => rich.exec("insertHTML", sanitizeForEditor(template.html)), 50);
    if (!composeDraft.subject && template.subject) {
      updateDraft({ subject: template.subject });
    }
  };

  const saveAsTemplate = async () => {
    const el = editorRef.current;
    if (!el || !htmlToPlainText(writtenHtml(el))) {
      return showToast("Écrivez d'abord le texte du modèle", "error");
    }
    const name = await askText({
      title: "Enregistrer comme modèle",
      field: { label: "Nom du modèle", value: composeDraft.subject },
      confirmLabel: "Enregistrer",
    });
    if (!name) return;
    try {
      await saveSnippet({
        kind: "template",
        name,
        html: writtenHtml(el),
        subject: composeDraft.subject,
        position: "below",
        data: null,
      });
      showToast("Modèle enregistré");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Modèle non enregistré");
    }
  };

  const runAiAction = async (action: AiAction) => {
    const el = editorRef.current;
    if (!el) return;
    const source = writtenHtml(el);
    if (!htmlToPlainText(source)) {
      showToast("Aucun texte à traiter", "error");
      return;
    }
    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await rewriteHtml(source, action, ai.targetLang);
      // Message fermé entre-temps : la réponse ne concerne pas le suivant.
      if (editorRef.current !== el) return;
      setRefused(new Set());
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
    if (!el || !aiResult) return;
    setAiResult(null);
    if (writtenHtml(el) !== aiResult.source) {
      showToast("Le texte a changé entre-temps : relancez l'assistant", "error");
      return;
    }
    replaceWritten(el, aiResult.finish((i, j) => refused.has(`${i}-${j}`)));
    updateDraft({ body: el.innerHTML });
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

  /** Sans faute trouvée, ou si tout est refusé, il n'y a rien à remplacer. */
  const canApply =
    !!aiResult &&
    (aiResult.action !== "correct" ||
      correctionKeys(aiResult.corrections).some((key) => !refused.has(key)));

  const aiActions = [
    { action: "correct", label: "Corriger l'orthographe" },
    { action: "rephrase", label: "Reformuler" },
    { action: "translate", label: `Traduire en ${ai.targetLang}` },
  ] as const;

  return (
    <Dialog
      open
      onClose={handleClose}
      // Sur la fenêtre entière : à l'ouverture, c'est elle qui a le clavier.
      onKeyDown={(e) => {
        const token = pressToken(e.nativeEvent);
        if (token === "ctrl+enter" && general.shortcuts !== "none") {
          e.preventDefault();
          if (!sending && !e.repeat) handleSend();
        } else if (
          token === "ctrl+k" &&
          mail.format !== "text" &&
          editorRef.current?.contains(e.target as Node)
        ) {
          e.preventDefault();
          rich.insertLink();
        }
      }}
      className="relative z-[100]"
    >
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
                <SelectMenu
                  value={composeDraft.accountId}
                  onChange={(e) => updateDraft({ accountId: e.target.value })}
                  className="min-h-[44px] bg-transparent text-sm text-ink outline-none"
                  wrapClassName="flex-1"
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.displayName} &lt;{account.email}&gt;
                    </option>
                  ))}
                </SelectMenu>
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

              <RichToolbar
                rich={rich}
                formatting={mail.format !== "text"}
                start={
                  dictation.supported && (
                    <button
                      type="button"
                      aria-pressed={dictation.listening}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={dictation.listening ? dictation.stop : dictation.start}
                      className={`flex h-9 flex-none items-center gap-2 rounded-lg px-2.5 text-sm ${
                        dictation.listening
                          ? "bg-accent font-medium text-white hover:bg-accent-strong"
                          : "hover:bg-subtle"
                      }`}
                    >
                      {dictation.listening ? <Square size={15} fill="currentColor" /> : <Mic size={17} />}
                      {dictation.listening ? "Arrêter" : "Dicter"}
                    </button>
                  )
                }
                below={
                  dictation.listening && (
                    <p
                      role="status"
                      className="flex items-center gap-2 border-b bg-accent-soft px-4 py-2 text-[13px] sm:px-6"
                    >
                      <Mic size={16} className="flex-none animate-pulse text-accent-text" />
                      <span className="min-w-0 truncate" dir="auto">
                        {dictation.heard || "Je vous écoute…"}
                      </span>
                    </p>
                  )
                }
              >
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
                <Menu>
                  <MenuButton className="flex h-9 flex-none items-center gap-2 rounded-lg px-2.5 text-sm hover:bg-subtle">
                    <LayoutTemplate size={17} />
                    Modèles
                  </MenuButton>
                  <MenuItems
                    modal={false}
                    anchor={{ to: "bottom start", gap: 4, padding: 12 }}
                    className="z-[120] w-[290px] rounded-xl border bg-surface p-1.5 text-sm text-ink shadow-xl outline-none"
                  >
                    {templates.map((t) => (
                      <MenuItem key={t.id}>
                        <button
                          type="button"
                          onClick={() => insertTemplate(t)}
                          className="block min-h-[42px] w-full truncate rounded-lg px-3 text-left data-[focus]:bg-subtle"
                        >
                          {t.name}
                        </button>
                      </MenuItem>
                    ))}
                    {!templates.length && (
                      <p className="px-3 py-2 text-muted">Aucun modèle pour le moment.</p>
                    )}
                    <MenuItem>
                      <button
                        type="button"
                        onClick={saveAsTemplate}
                        className="block min-h-[42px] w-full rounded-lg px-3 text-left font-medium text-accent-text data-[focus]:bg-subtle"
                      >
                        Enregistrer ce texte comme modèle
                      </button>
                    </MenuItem>
                  </MenuItems>
                </Menu>
                <SelectMenu
                  aria-label="Signature"
                  title="Signature"
                  value={signatures.some((x) => x.id === signatureId) ? signatureId : ""}
                  onChange={(e) => showSignature(e.target.value)}
                  className="h-9 rounded-lg bg-transparent px-1.5 text-sm hover:bg-subtle"
                  wrapClassName="max-w-[190px] flex-none"
                >
                  <option value="">Sans signature</option>
                  {signatures.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </SelectMenu>
                {mail.format === "text" && (
                  <span className="flex-none px-2 text-[13px] text-muted">Texte brut</span>
                )}
              </RichToolbar>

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
                          forwardWhole: undefined,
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
                {...rich.editorProps}
                style={{
                  fontFamily: mail.fontFamily || undefined,
                  fontSize: mail.fontSize || undefined,
                  color: mail.fontColor || undefined,
                }}
                // Fond blanc dans tous les thèmes : ce que verra le destinataire.
                className="rich-text min-h-[240px] w-full flex-1 bg-white px-4 py-5 text-[15px] leading-relaxed text-gray-900 outline-none sm:px-6"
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
                {aiResult && (
                  <div className="rounded-xl bg-accent-soft p-3.5">
                    {aiResult.action === "correct" ? (
                      <AiCorrections
                        corrections={aiResult.corrections}
                        refused={refused}
                        onChange={setRefused}
                      />
                    ) : (
                      <div className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                        {aiResult.text}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canApply && (
                        <button
                          type="button"
                          onClick={applyAiResult}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-strong"
                        >
                          <Check size={15} />
                          {aiResult.action === "correct" ? "Appliquer" : "Remplacer le texte"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAiResult(null)}
                        className="min-h-[38px] rounded-lg px-3 text-[13px] font-medium hover:bg-subtle"
                      >
                        {canApply ? "Ignorer" : "Fermer"}
                      </button>
                    </div>
                  </div>
                )}
              </aside>
            )}
          </div>
        </Dialog.Panel>
      </div>
      {outboxBar}
    </Dialog>
  );
}

"use client";

import { useRef, useState } from "react";
import {
  Star,
  ArrowDown,
  ArrowUp,
  Archive,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Reply,
  ReplyAll,
  Forward,
  Mail,
  MailOpen,
  Paperclip,
  ArrowLeft,
  Download,
  Eye,
  Loader2,
  Languages,
  MoreHorizontal,
  Printer,
  FileDown,
  Code,
  Ban,
  FolderInput,
} from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { useMessageTranslation } from "@/hooks/mail/useMessageTranslation";
import { useReadAloud } from "@/hooks/mail/useReadAloud";
import type { MailAttachment } from "@/types/mail";
import PortalMenu, { MenuItem, MenuLabel, MenuSeparator } from "./PortalMenu";
import MailSourceModal from "./MailSourceModal";
import MailConfirmModal from "./MailConfirmModal";
import MailBody from "./MailBody";
import MailSummaryBox from "./MailSummaryBox";
import ReadAloudButton from "./ReadAloudButton";
import { canSpeak } from "@/lib/mail/speech";
import { apiFetch } from "@/lib/mail/apiClient";
import { addressLabel, type ReplyMode } from "@/lib/mail/compose";
import { saveBlob } from "@/lib/download";
import { downloadEml, printMessage } from "@/lib/mail/messageExport";
import { isPreviewable } from "@/lib/mail/text";

function formatBytes(bytes?: number): string {
  if (typeof bytes !== "number") return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** « Camille Roussel » → « CR ». */
function initials(name: string): string {
  const words = name.replace(/["'<>]/g, "").split(/[\s@._-]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

export default function MailMessageView() {
  const {
    selectedMessage,
    setStarred,
    archiveMessage,
    trashMessage,
    spamMessage,
    notSpam,
    openReply,
    closeMessage,
    openNeighbour,
    hasPrevious,
    hasNext,
    viewMode,
    showToast,
    markRead,
    moveToFolder,
    folderMap,
    blockSender,
  } = useMail();

  const { enabled: aiEnabled, targetLang, voiceRate } = useSettings().settings.ai;
  const [loadingAtt, setLoadingAtt] = useState<Set<string>>(new Set());
  const translation = useMessageTranslation({
    messageId: selectedMessage?.id,
    subject: selectedMessage?.subject ?? "",
    lang: targetLang,
    notify: showToast,
  });
  const reading = useReadAloud({
    messageId: selectedMessage?.id,
    subject: translation.translatedSubject || selectedMessage?.subject || "",
    frame: translation.frame,
    rate: voiceRate,
    notify: showToast,
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const moreAnchorRef = useRef<HTMLButtonElement | null>(null);

  if (!selectedMessage) {
    return (
      <div
        className="flex flex-col items-center justify-center h-full gap-3 bg-subtle text-muted"
      >
        <Mail size={48} />
        <p className="text-sm">Sélectionnez un message à lire</p>
      </div>
    );
  }

  const message = selectedMessage;
  const inSpam =
    !!selectedMessage && folderMap[selectedMessage.primaryFolderId]?.folderType === "spam";

  // Les images intégrées au corps ne sont pas des pièces jointes ; on garde leur
  // rang d'origine, qui identifie le fichier côté serveur.
  const files = (message.attachments ?? [])
    .map((att, i) => ({ att, i }))
    .filter(({ att }) => !att.inline);
  const moveTargets = Object.values(folderMap).filter(
    (f) => f.accountId === message.accountId && f.id !== message.primaryFolderId
  );

  const reply = (mode: ReplyMode) => openReply(message, mode);
  const fullDate = format(message.timestamp, "d MMM yyyy, HH:mm", { locale: fr });
  const senderName = message.from.name || message.from.email || "(inconnu)";

  const handleAttachment = async (
    att: MailAttachment,
    index: number,
    mode: "download" | "open"
  ) => {
    const key = `${message.id}:${index}`;
    // L'onglet doit être ouvert pendant le clic : après l'attente réseau, le
    // navigateur le bloquerait.
    const tab = mode === "open" ? window.open("", "_blank") : null;
    setLoadingAtt((prev) => new Set(prev).add(key));
    try {
      const params = new URLSearchParams({
        messageId: message.id,
        index: String(att.index ?? index),
        disposition: mode === "open" ? "inline" : "attachment",
      });
      const res = await apiFetch(`/api/mail/attachment?${params}`);
      const blob = await res.blob();
      if (tab && isPreviewable(blob.type)) {
        const url = URL.createObjectURL(blob);
        tab.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        tab?.close();
        saveBlob(blob, att.filename || "piece-jointe");
      }
    } catch (error) {
      tab?.close();
      showToast(
        error instanceof Error ? error.message : "Erreur de téléchargement",
        "error"
      );
    } finally {
      setLoadingAtt((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const actionBtn = (
    onClick: () => void,
    title: string,
    children: React.ReactNode,
    extra = "",
    disabled = false
  ) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`flex h-10 w-10 flex-none items-center justify-center rounded-[9px] hover:bg-subtle disabled:pointer-events-none disabled:opacity-30 ${extra}`}
    >
      {children}
    </button>
  );

  const secondaryReply = (mode: ReplyMode, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => reply(mode)}
      className="flex min-h-[44px] items-center gap-2 rounded-[10px] border px-4 text-sm font-medium hover:bg-subtle"
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div
      className="flex flex-col h-full bg-surface text-ink"
    >
      <div className="flex min-h-[56px] flex-none items-center gap-0.5 overflow-x-auto border-b px-2 sm:px-4">
        {actionBtn(
          () => closeMessage(),
          "Retour à la liste",
          <ArrowLeft size={19} />,
          { list: "", bottom: "md:hidden", right: "lg:hidden" }[viewMode]
        )}
        {actionBtn(() => archiveMessage(message), "Archiver", <Archive size={19} />)}
        {actionBtn(
          () => trashMessage(message),
          "Supprimer",
          <Trash2 size={19} />,
          "hover:text-red-500"
        )}
        {actionBtn(
          () => (inSpam ? notSpam(message) : spamMessage(message)),
          inSpam ? "Ce n'est pas un spam" : "Signaler comme spam",
          inSpam ? <ShieldCheck size={19} /> : <ShieldAlert size={19} />,
          // Sur téléphone : menu « Plus d'actions », Déplacer vers Spam.
          inSpam ? "" : "hidden sm:flex"
        )}
        {actionBtn(
          () => markRead(message, !message.read),
          message.read ? "Marquer comme non lu" : "Marquer comme lu",
          message.read ? <Mail size={19} /> : <MailOpen size={19} />
        )}
        {actionBtn(
          () => setStarred(message, !message.starred),
          message.starred ? "Retirer des favoris" : "Ajouter aux favoris",
          <Star
            size={19}
            className={message.starred ? "text-accent-text" : ""}
            fill={message.starred ? "currentColor" : "none"}
          />
        )}
        <div className="flex-1" />
        {actionBtn(
          () => openNeighbour(-1),
          "Message précédent",
          <ArrowUp size={19} />,
          "",
          !hasPrevious
        )}
        {actionBtn(
          () => openNeighbour(1),
          "Message suivant",
          <ArrowDown size={19} />,
          "",
          !hasNext
        )}
        {/* Sur téléphone, le bouton Répondre est sous le message. */}
        {actionBtn(
          () => reply("reply"),
          "Répondre",
          <Reply size={19} />,
          "hidden sm:flex"
        )}
        {aiEnabled &&
          actionBtn(
            () => {
              reading.stop();
              if (translation.active) translation.showOriginal();
              else translation.translate();
            },
            translation.active ? "Voir l'original" : `Traduire en ${targetLang}`,
            translation.loading ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <Languages
                size={19}
                className={translation.active ? "text-accent-text" : ""}
              />
            ),
            "",
            translation.loading && !translation.active
          )}
        <button
          ref={moreAnchorRef}
          type="button"
          title="Plus d'actions"
          onClick={() => setMoreOpen(true)}
          className="p-2 rounded-lg transition-colors hover:bg-subtle"
        >
          <MoreHorizontal size={18} />
        </button>
      </div>

      {/* La clé remet la lecture en haut à chaque message. */}
      <div key={message.id} className="flex-1 overflow-y-auto">
        <div className="flex max-w-[860px] flex-col gap-5 px-4 pt-6 sm:px-8">
          <h1 className="break-words font-title text-[1.6rem] font-semibold leading-tight">
            {translation.translatedSubject || message.subject || "(sans objet)"}
          </h1>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full bg-subtle text-sm font-semibold"
            >
              {initials(senderName)}
            </span>
            <div className="min-w-0 flex-1 text-sm leading-normal">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <strong className="break-words font-semibold">{senderName}</strong>
                {message.from.name && (
                  <span className="break-all text-muted">{message.from.email}</span>
                )}
              </div>
              <div className="line-clamp-2 break-words text-[13px] text-muted">
                À {message.to.map(addressLabel).join(", ") || "(personne)"}
                {!!message.cc?.length &&
                  `, copie à ${message.cc.map(addressLabel).join(", ")}`}
              </div>
              <div className="text-[13px] text-muted sm:hidden">{fullDate}</div>
            </div>
            <span className="hidden flex-none text-[13px] text-muted sm:inline">
              {fullDate}
            </span>
          </div>
        </div>

        {!message.isDraft && (aiEnabled || canSpeak()) && (
          <div className="flex flex-wrap gap-2 px-4 pt-4 sm:px-8">
            {aiEnabled && <MailSummaryBox message={message} />}
            {canSpeak() && (
              <ReadAloudButton reading={reading} disabled={translation.loading} />
            )}
          </div>
        )}

        {(translation.active || translation.loading) && (
          <div className="px-4 pt-5 sm:px-8">
            <div
              role="status"
              className="flex max-w-[796px] flex-wrap items-center gap-x-2 rounded-[10px] bg-accent-soft py-1.5 pl-3.5 pr-1.5 text-[13px]"
            >
              {translation.loading ? (
                <Loader2 size={17} className="flex-none animate-spin text-accent-text" />
              ) : (
                <Languages size={17} className="flex-none text-accent-text" />
              )}
              <span className="min-w-0 flex-1">
                {translation.loading
                  ? `Traduction en ${targetLang}… ${translation.progress} %`
                  : `Traduit en ${targetLang} par l'assistant IA`}
              </span>
              <button
                type="button"
                onClick={() => {
                  reading.stop();
                  translation.showOriginal();
                }}
                className="min-h-[36px] rounded-lg px-2.5 font-semibold text-accent-text hover:bg-subtle"
              >
                {translation.active ? "Voir l'original" : "Annuler"}
              </button>
            </div>
          </div>
        )}

        <div className="max-w-[860px] px-4 py-5 sm:px-8">
          <MailBody
            key={message.id}
            message={message}
            frameRef={translation.frame}
            onFrameLoad={() => {
              reading.stop();
              translation.onFrameLoad();
            }}
          />
        </div>

        {files.length > 0 && (
          <div
            className="max-w-[860px] px-4 pb-5 sm:px-8"
          >
            <div className="text-xs font-medium opacity-60 mb-2">
              {files.length} pièce{files.length > 1 ? "s" : ""} jointe{files.length > 1 ? "s" : ""}
            </div>
            <div className="flex flex-wrap gap-2">
              {files.map(({ att, i }) => {
                const loading = loadingAtt.has(`${message.id}:${i}`);
                const previewable = isPreviewable(att.contentType);
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-lg text-sm border bg-subtle border-line"
                  >
                    <Paperclip size={14} className="flex-shrink-0 opacity-60" />
                    <div className="min-w-0">
                      <div className="truncate max-w-[180px]">
                        {att.filename}
                      </div>
                      {formatBytes(att.size) && (
                        <div className="text-xs opacity-50">
                          {formatBytes(att.size)}
                        </div>
                      )}
                    </div>
                    {loading ? (
                      <span className="p-1.5">
                        <Loader2 size={16} className="animate-spin" />
                      </span>
                    ) : (
                      <div className="flex items-center">
                        {previewable && (
                          <button
                            type="button"
                            title="Ouvrir / aperçu"
                            onClick={() => handleAttachment(att, i, "open")}
                            className="p-1.5 rounded-md hover:bg-subtle"
                          >
                            <Eye size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Télécharger"
                          onClick={() => handleAttachment(att, i, "download")}
                          className="p-1.5 rounded-md hover:bg-subtle"
                        >
                          <Download size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 px-4 pb-8 sm:px-8">
          <button
            type="button"
            onClick={() => reply("reply")}
            className="flex min-h-[44px] items-center gap-2 rounded-[10px] bg-accent px-[18px] text-sm font-semibold text-white hover:bg-accent-strong"
          >
            <Reply size={18} />
            Répondre
          </button>
          {secondaryReply("replyAll", "Répondre à tous", <ReplyAll size={18} />)}
          {secondaryReply("forward", "Transférer", <Forward size={18} />)}
        </div>
      </div>

      {/* Menu « Plus d'actions » (portail) */}
      <PortalMenu
        open={moreOpen}
        anchorRef={moreAnchorRef}
        onClose={() => setMoreOpen(false)}
      >
        <MenuLabel>Déplacer vers…</MenuLabel>
        {moveTargets.map((f) => (
            <MenuItem
              key={f.id}
              icon={<FolderInput size={16} />}
              onClick={() => {
                setMoreOpen(false);
                moveToFolder(message, f.id);
              }}
            >
              {f.name}
            </MenuItem>
          ))}

        <MenuSeparator />
        <MenuItem
          icon={<Printer size={16} />}
          onClick={() => {
            printMessage(message);
            setMoreOpen(false);
          }}
        >
          Imprimer
        </MenuItem>
        <MenuItem
          icon={<FileDown size={16} />}
          onClick={() => {
            downloadEml(message).catch((e: Error) => showToast(e.message, "error"));
            setMoreOpen(false);
          }}
        >
          Télécharger (.eml)
        </MenuItem>
        <MenuItem
          icon={<Code size={16} />}
          onClick={() => {
            setSourceOpen(true);
            setMoreOpen(false);
          }}
        >
          Afficher la source
        </MenuItem>

        <MenuSeparator />
        <MenuItem
          danger
          icon={<Ban size={16} />}
          onClick={() => {
            setBlockOpen(true);
            setMoreOpen(false);
          }}
        >
          Bloquer l&apos;expéditeur
        </MenuItem>
      </PortalMenu>

      <MailSourceModal
        message={sourceOpen ? message : null}
        onClose={() => setSourceOpen(false)}
      />

      <MailConfirmModal
        isOpen={blockOpen}
        title="Bloquer l'expéditeur"
        destructive
        confirmLabel="Bloquer et signaler"
        message={`Bloquer « ${
          message.from.email || "cet expéditeur"
        } » ? Ce message sera déplacé dans le Spam et l'adresse sera ajoutée à votre liste d'expéditeurs bloqués.`}
        onCancel={() => setBlockOpen(false)}
        onConfirm={async () => {
          setBlockOpen(false);
          await blockSender(message);
        }}
      />
    </div>
  );
}

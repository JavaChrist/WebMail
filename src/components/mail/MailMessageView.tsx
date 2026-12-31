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
  X,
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
import type { MailAttachment } from "@/types/mail";
import PortalMenu, { MenuItem, MenuLabel, MenuSeparator } from "./PortalMenu";
import MailSourceModal from "./MailSourceModal";
import MailConfirmModal from "./MailConfirmModal";
import MailBody from "./MailBody";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import { addressLabel, type ReplyMode } from "@/lib/mail/compose";
import { saveBlob } from "@/lib/download";
import { downloadEml, printMessage } from "@/lib/mail/messageExport";
import { htmlToPlainText, isPreviewable } from "@/lib/mail/text";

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

  const { enabled: aiEnabled, targetLang } = useSettings().settings.ai;
  const [loadingAtt, setLoadingAtt] = useState<Set<string>>(new Set());
  const [translating, setTranslating] = useState(false);
  const [translated, setTranslated] = useState<{
    id: string;
    text: string;
    lang: string;
  } | null>(null);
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
  // Une traduction arrivée après un changement de message ne s'affiche pas.
  const translation = translated?.id === message.id ? translated : null;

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

  const handleTranslate = async () => {
    const text =
      message.contentText && message.contentText.trim()
        ? message.contentText
        : htmlToPlainText(message.contentHtml || "");
    if (!text.trim()) {
      showToast("Aucun texte à traduire", "error");
      return;
    }
    setTranslating(true);
    try {
      const { result } = await apiJson<{ result: string }>("/api/mail/ai", {
        text,
        action: "translate",
        targetLang,
      });
      setTranslated({ id: message.id, text: result, lang: targetLang });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Erreur de traduction",
        "error"
      );
    } finally {
      setTranslating(false);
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
            handleTranslate,
            `Traduire en ${targetLang}`,
            translating ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <Languages size={19} />
            )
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
            {message.subject || "(sans objet)"}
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

        {translation !== null && (
          <div
            className="mx-4 mt-5 max-w-[796px] rounded-xl p-4 sm:mx-8 border-line bg-accent-soft"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-text">
                <Languages size={14} />
                Traduction ({translation.lang})
              </div>
              <button
                type="button"
                onClick={() => setTranslated(null)}
                title="Masquer la traduction (voir l'original)"
                className="p-1 rounded hover:bg-subtle"
              >
                <X size={14} />
              </button>
            </div>
            <div className="text-sm whitespace-pre-wrap">{translation.text}</div>
          </div>
        )}

        <div className="max-w-[860px] px-4 py-5 sm:px-8">
          <MailBody key={message.id} message={message} />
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

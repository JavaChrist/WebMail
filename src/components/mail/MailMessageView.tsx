"use client";

import { useRef, useState } from "react";
import {
  Star,
  Archive,
  Trash2,
  ShieldAlert,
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
import { useTheme } from "@/context/ThemeContext";
import { useMail } from "@/context/MailContext";
import type { MailAttachment } from "@/types/mail";
import PortalMenu, { MenuItem, MenuLabel, MenuSeparator } from "./PortalMenu";
import MailSourceModal from "./MailSourceModal";
import MailConfirmModal from "./MailConfirmModal";
import MailBody from "./MailBody";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import { addressLabel, buildReply, type ReplyMode } from "@/lib/mail/compose";
import { saveBlob } from "@/lib/download";
import { downloadEml, printMessage } from "@/lib/mail/messageExport";
import { htmlToPlainText, isPreviewable } from "@/lib/mail/text";

function formatBytes(bytes?: number): string {
  if (typeof bytes !== "number") return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function MailMessageView() {
  const { isDarkMode } = useTheme();
  const {
    selectedMessage,
    setStarred,
    archiveMessage,
    trashMessage,
    spamMessage,
    openCompose,
    accounts,
    closeMessage,
    viewMode,
    searchActive,
    showToast,
    markRead,
    moveToFolder,
    folderMap,
    blockSender,
  } = useMail();

  const [loadingAtt, setLoadingAtt] = useState<Set<string>>(new Set());
  const [translating, setTranslating] = useState(false);
  const [translated, setTranslated] = useState<{ id: string; text: string } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const moreAnchorRef = useRef<HTMLButtonElement | null>(null);

  if (!selectedMessage) {
    return (
      <div
        className={`flex flex-col items-center justify-center h-full gap-3 ${
          isDarkMode ? "bg-gray-900 text-gray-500" : "bg-gray-50 text-gray-400"
        }`}
      >
        <Mail size={48} />
        <p className="text-sm">Sélectionnez un message à lire</p>
      </div>
    );
  }

  const message = selectedMessage;
  // Une traduction arrivée après un changement de message ne s'affiche pas.
  const translation = translated?.id === message.id ? translated.text : null;

  // Les images intégrées au corps ne sont pas des pièces jointes ; on garde leur
  // rang d'origine, qui identifie le fichier côté serveur.
  const files = (message.attachments ?? [])
    .map((att, i) => ({ att, i }))
    .filter(({ att }) => !att.inline);
  const moveTargets = Object.values(folderMap).filter(
    (f) => f.accountId === message.accountId && f.id !== message.primaryFolderId
  );

  const reply = (mode: ReplyMode) =>
    openCompose(buildReply(message, mode, accounts.map((a) => a.email)));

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
        targetLang: "français",
      });
      setTranslated({ id: message.id, text: result });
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
    extra = ""
  ) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-2 rounded-lg transition-colors ${
        isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-100"
      } ${extra}`}
    >
      {children}
    </button>
  );

  return (
    <div
      className={`flex flex-col h-full ${
        isDarkMode ? "bg-gray-900 text-gray-100" : "bg-white text-gray-900"
      }`}
    >
      <div
        className={`flex items-center gap-1 px-2 sm:px-4 h-14 border-b overflow-x-auto flex-shrink-0 ${
          isDarkMode ? "border-gray-800" : "border-gray-200"
        }`}
      >
        {actionBtn(
          () => closeMessage(),
          "Retour",
          <ArrowLeft size={18} />,
          viewMode === "list" || searchActive ? "" : "lg:hidden"
        )}
        {actionBtn(
          () => setStarred(message, !message.starred),
          message.starred ? "Retirer des favoris" : "Ajouter aux favoris",
          <Star
            size={18}
            className={message.starred ? "text-yellow-400" : ""}
            fill={message.starred ? "currentColor" : "none"}
          />
        )}
        {actionBtn(() => archiveMessage(message), "Archiver", <Archive size={18} />)}
        {actionBtn(() => spamMessage(message), "Spam", <ShieldAlert size={18} />)}
        {actionBtn(
          () => trashMessage(message),
          "Corbeille",
          <Trash2 size={18} />,
          "text-red-500"
        )}
        {actionBtn(
          handleTranslate,
          "Traduire en français",
          translating ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Languages size={18} className="text-violet-500" />
          )
        )}
        <div className="flex-1" />
        {actionBtn(() => reply("reply"), "Répondre", <Reply size={18} />)}
        {actionBtn(() => reply("replyAll"), "Répondre à tous", <ReplyAll size={18} />)}
        {actionBtn(() => reply("forward"), "Transférer", <Forward size={18} />)}
        <button
          ref={moreAnchorRef}
          type="button"
          title="Plus d'actions"
          onClick={() => setMoreOpen(true)}
          className={`p-2 rounded-lg transition-colors ${
            isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-100"
          }`}
        >
          <MoreHorizontal size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div
          className={`px-6 py-4 border-b ${
            isDarkMode ? "border-gray-800" : "border-gray-200"
          }`}
        >
          <h1 className="text-xl font-semibold mb-3">
            {message.subject || "(sans objet)"}
          </h1>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="font-medium truncate">
                {addressLabel(message.from)}
              </div>
              <div className="text-sm opacity-60 truncate">
                À : {message.to.map(addressLabel).join(", ") || "—"}
              </div>
              {message.cc && message.cc.length > 0 && (
                <div className="text-sm opacity-60 truncate">
                  Cc : {message.cc.map(addressLabel).join(", ")}
                </div>
              )}
            </div>
            <div className="text-sm opacity-60 flex-shrink-0">
              {format(message.timestamp, "d MMM yyyy 'à' HH:mm", { locale: fr })}
            </div>
          </div>
        </div>

        {files.length > 0 && (
          <div
            className={`px-6 py-3 border-b ${
              isDarkMode ? "border-gray-800" : "border-gray-200"
            }`}
          >
            <div className="text-xs font-medium opacity-60 mb-2">
              {files.length} pièce(s) jointe(s)
            </div>
            <div className="flex flex-wrap gap-2">
              {files.map(({ att, i }) => {
                const loading = loadingAtt.has(`${message.id}:${i}`);
                const previewable = isPreviewable(att.contentType);
                return (
                  <div
                    key={i}
                    className={`flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-lg text-sm border ${
                      isDarkMode
                        ? "bg-gray-800 border-gray-700"
                        : "bg-gray-50 border-gray-200"
                    }`}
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
                            className={`p-1.5 rounded-md ${
                              isDarkMode
                                ? "hover:bg-gray-700"
                                : "hover:bg-gray-200"
                            }`}
                          >
                            <Eye size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Télécharger"
                          onClick={() => handleAttachment(att, i, "download")}
                          className={`p-1.5 rounded-md ${
                            isDarkMode ? "hover:bg-gray-700" : "hover:bg-gray-200"
                          }`}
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

        {translation !== null && (
          <div
            className={`mx-6 mt-4 rounded-lg border p-3 ${
              isDarkMode
                ? "border-violet-500/40 bg-violet-500/10"
                : "border-violet-300 bg-violet-50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-500">
                <Languages size={14} />
                Traduction (français)
              </div>
              <button
                type="button"
                onClick={() => setTranslated(null)}
                title="Masquer la traduction (voir l'original)"
                className={`p-1 rounded ${
                  isDarkMode ? "hover:bg-gray-700" : "hover:bg-gray-200"
                }`}
              >
                <X size={14} />
              </button>
            </div>
            <div className="text-sm whitespace-pre-wrap">{translation}</div>
          </div>
        )}

        <div className="px-6 py-5">
          <MailBody key={message.id} message={message} />
        </div>
      </div>

      {/* Menu « Plus d'actions » (portail) */}
      <PortalMenu
        open={moreOpen}
        anchorRef={moreAnchorRef}
        onClose={() => setMoreOpen(false)}
      >
        <MenuItem
          icon={message.read ? <Mail size={16} /> : <MailOpen size={16} />}
          onClick={() => {
            markRead(message, !message.read);
            setMoreOpen(false);
          }}
        >
          {message.read ? "Marquer comme non lu" : "Marquer comme lu"}
        </MenuItem>

        <MenuSeparator />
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

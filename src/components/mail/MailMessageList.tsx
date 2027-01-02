"use client";

import { useEffect, useRef, useState } from "react";
import {
  Paperclip,
  Sparkles,
  RefreshCw,
  Inbox,
  Star,
  Mail,
  MailOpen,
  Archive,
  ShieldAlert,
  Trash2,
  FolderInput,
  Printer,
  FileDown,
  Code,
  Ban,
} from "lucide-react";
import { format, isThisWeek, isToday, isYesterday } from "date-fns";
import { fr } from "date-fns/locale";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { readStyle } from "./readStyle";
import type { MailMessage } from "@/types/mail";
import Checkbox from "./Checkbox";
import MailActionBar from "./MailActionBar";
import PortalMenu, { MenuItem, MenuLabel, MenuSeparator } from "./PortalMenu";
import MailSourceModal from "./MailSourceModal";
import MailConfirmModal from "./MailConfirmModal";
import type { ReplyMode } from "@/lib/mail/compose";
import { LIST_FILTERS } from "@/lib/mail/listFilter";
import { downloadEml, printMessage } from "@/lib/mail/messageExport";

function formatDate(date: Date): string {
  if (isToday(date)) return format(date, "HH:mm", { locale: fr });
  if (isYesterday(date)) return "Hier";
  if (isThisWeek(date, { weekStartsOn: 1 })) return format(date, "EEE", { locale: fr });
  return format(date, "d MMM", { locale: fr });
}

const MULTI_HINT = "Sélectionnez un message";
const SINGLE_HINT = "Sélectionnez un seul message";

export default function MailMessageList() {
  const {
    listedMessages: visible,
    listFilter: filter,
    setListFilter: setFilter,
    messagesLoading,
    hasMoreMessages,
    loadMoreMessages,
    selectedMessage,
    openMessage,
    setStarred,
    folders,
    selectedFolderId,
    unreadCounts,
    archiveMessage,
    trashMessage,
    spamMessage,
    moveToFolder,
    openReply,
    showToast,
    markRead,
    openDraft,
    blockSender,
  } = useMail();

  const { ai } = useSettings().settings;
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [loadingMore, setLoadingMore] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [sourceMsg, setSourceMsg] = useState<MailMessage | null>(null);
  const [blockTarget, setBlockTarget] = useState<MailMessage | null>(null);
  const moreAnchorRef = useRef<HTMLElement | null>(null);
  const moveAnchorRef = useRef<HTMLElement | null>(null);

  // Une sélection ne doit pas survivre au changement de dossier ou de filtre.
  useEffect(() => setChecked(new Set()), [selectedFolderId, filter]);

  const currentFolder = folders.find((f) => f.id === selectedFolderId);
  const unread = (selectedFolderId && unreadCounts[selectedFolderId]) || 0;

  const toggleCheck = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const targets = visible.filter((m) => checked.has(m.id));
  const single = targets.length === 1 ? targets[0] : null;
  const allChecked = visible.length > 0 && targets.length === visible.length;
  const toggleAll = () =>
    setChecked(allChecked ? new Set() : new Set(visible.map((m) => m.id)));

  const runOnTargets = async (fn: (list: MailMessage[]) => Promise<void>) => {
    setChecked(new Set());
    await fn(targets);
  };

  const toggleStars = (list: MailMessage[]) =>
    setStarred(list, !list.every((m) => m.starred));

  const reply = (mode: ReplyMode) => {
    if (single) openReply(single, mode);
  };

  // Les messages cochés passent avant le message ouvert.
  useShortcuts(
    targets.length
      ? {
          mailReply: () => reply("reply"),
          mailReplyAll: () => reply("replyAll"),
          mailForward: () => reply("forward"),
          mailArchive: () => runOnTargets(archiveMessage),
          mailDelete: () => runOnTargets(trashMessage),
          mailRead: () => runOnTargets((list) => markRead(list, true)),
          mailUnread: () => runOnTargets((list) => markRead(list, false)),
          mailStar: () => runOnTargets(toggleStars),
          mailSpam: () => runOnTargets(spamMessage),
          mailNotSpam: () => undefined,
        }
      : {},
    1
  );

  /** Dans Envoyés et Brouillons, c'est le destinataire qui est utile. */
  const senderLabel = (m: MailMessage) => {
    const outgoing =
      currentFolder?.folderType === "sent" || currentFolder?.folderType === "drafts";
    const who = outgoing ? m.to[0] : m.from;
    const label = who?.name || who?.email || (outgoing ? "(sans destinataire)" : "(inconnu)");
    return outgoing ? `À : ${label}` : label;
  };

  const quickAction = (
    title: string,
    icon: React.ReactNode,
    onClick: () => void,
    extra = ""
  ) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`rounded-md p-1.5 hover:bg-line ${extra}`}
    >
      {icon}
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface text-ink">
      <div className="flex flex-none flex-col gap-3 border-b px-4 pb-3 pt-4">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={allChecked}
            label={allChecked ? "Tout désélectionner" : "Tout sélectionner"}
            onToggle={toggleAll}
          />
          <h2 className="truncate font-title text-[1.3rem] font-semibold leading-tight">
            {currentFolder?.name ?? "Messages"}
          </h2>
          {unread > 0 && (
            <span className="flex-none text-[13px] text-muted">
              {unread} non lu{unread > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {targets.length > 0 ? (
          <MailActionBar
            hasTarget
            hasSingle={!!single}
            flagged={single?.starred}
            selectedCount={targets.length}
            onDelete={() => runOnTargets(trashMessage)}
            onArchive={() => runOnTargets(archiveMessage)}
            onSpam={() => runOnTargets(spamMessage)}
            onReply={() => reply("reply")}
            onReplyAll={() => reply("replyAll")}
            onForward={() => reply("forward")}
            onFlag={() => runOnTargets(toggleStars)}
            onMove={(e) => {
              moveAnchorRef.current = e.currentTarget;
              setMoveOpen(true);
            }}
            onMore={(e) => {
              moreAnchorRef.current = e.currentTarget;
              setMoreOpen(true);
            }}
          />
        ) : (
          <div role="group" aria-label="Filtrer" className="flex flex-wrap gap-1.5">
            {LIST_FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`min-h-[34px] rounded-full border px-3 text-[13px] font-medium ${
                  filter === id
                    ? "border-ink bg-ink text-surface"
                    : "hover:bg-subtle"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-20 md:pb-0">
        {messagesLoading ? (
          <div className="flex h-32 items-center justify-center text-muted">
            <RefreshCw size={20} className="animate-spin" />
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-muted">
            <Inbox size={32} strokeWidth={1.5} />
            <p className="text-sm">
              {filter === "all" ? "Aucun message" : "Aucun message pour ce filtre"}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((message) => {
              const isSelected = selectedMessage?.id === message.id;
              const isChecked = checked.has(message.id);
              const style = readStyle(message.read);
              return (
                <li
                  key={message.id}
                  data-message={message.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/messageId", message.id)
                  }
                  onClick={() =>
                    currentFolder?.folderType === "drafts" || message.isDraft
                      ? openDraft(message)
                      : openMessage(message)
                  }
                  className={`group relative flex cursor-pointer gap-3 px-4 py-[var(--row-y)] ${
                    isSelected || isChecked ? "bg-accent-soft" : "hover:bg-subtle"
                  }`}
                >
                  {/* La pastille des non lus laisse place à la case au survol. */}
                  <span className="relative mt-0.5 h-[18px] w-[18px] flex-none">
                    {!message.read && !isChecked && (
                      <span className="absolute left-1 top-1 h-2.5 w-2.5 rounded-full bg-accent-text group-hover:opacity-0 [@media(hover:none)]:hidden" />
                    )}
                    <Checkbox
                      checked={isChecked}
                      label="Sélectionner ce message"
                      onToggle={() => toggleCheck(message.id)}
                      className={
                        isChecked
                          ? ""
                          : "absolute inset-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
                      }
                    />
                  </span>

                  {/* Un vrai bouton : la liste se parcourt aussi au clavier. */}
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col gap-0.5 text-left text-sm"
                  >
                    <span className="flex w-full items-baseline gap-2">
                      <span className={`min-w-0 flex-1 truncate ${style}`}>
                        {senderLabel(message)}
                      </span>
                      <span className={`flex-none text-xs ${style}`}>
                        {formatDate(message.timestamp)}
                      </span>
                    </span>
                    <span className={`w-full truncate pr-7 ${style}`}>
                      {!message.read && <span className="sr-only">Non lu : </span>}
                      {message.subject || "(sans objet)"}
                    </span>
                    <span className="flex w-full items-center gap-1.5 pr-7 text-[13px] text-muted">
                      {message.hasAttachments && (
                        <Paperclip size={13} className="flex-none" aria-label="Pièce jointe" />
                      )}
                      {ai.enabled && ai.summaryInList && message.summary ? (
                        <>
                          <Sparkles
                            size={13}
                            aria-label="Résumé"
                            className="flex-none self-start mt-0.5 text-accent-text"
                          />
                          <span className="line-clamp-2">{message.summary.text}</span>
                        </>
                      ) : (
                        <span className="truncate">{message.snippet}</span>
                      )}
                    </span>
                  </button>

                  <div className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-lg group-hover:bg-subtle">
                    <span className="hidden items-center gap-0.5 group-hover:flex [@media(hover:none)]:!hidden">
                      {quickAction(
                        message.read ? "Marquer comme non lu" : "Marquer comme lu",
                        message.read ? <Mail size={16} /> : <MailOpen size={16} />,
                        () => markRead(message, !message.read)
                      )}
                      {quickAction("Archiver", <Archive size={16} />, () =>
                        archiveMessage(message)
                      )}
                      {quickAction("Signaler comme spam", <ShieldAlert size={16} />, () =>
                        spamMessage(message)
                      )}
                      {quickAction(
                        "Supprimer",
                        <Trash2 size={16} />,
                        () => trashMessage(message),
                        "hover:text-red-500"
                      )}
                    </span>
                    {quickAction(
                      message.starred ? "Retirer des favoris" : "Ajouter aux favoris",
                      <Star size={17} fill={message.starred ? "currentColor" : "none"} />,
                      () => setStarred(message, !message.starred),
                      message.starred ? "text-accent-text" : "text-muted"
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!messagesLoading && hasMoreMessages && (
          <div className="p-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={async () => {
                setLoadingMore(true);
                await loadMoreMessages();
                setLoadingMore(false);
              }}
              className="min-h-[40px] px-3 text-sm font-medium text-accent-text hover:underline disabled:opacity-50"
            >
              {loadingMore ? "Chargement…" : "Charger plus de messages"}
            </button>
          </div>
        )}
      </div>

      <PortalMenu
        open={moveOpen}
        anchorRef={moveAnchorRef}
        onClose={() => setMoveOpen(false)}
      >
        <MenuLabel>Déplacer vers…</MenuLabel>
        {folders
          .filter((f) => f.id !== selectedFolderId)
          .map((f) => (
            <MenuItem
              key={f.id}
              icon={<FolderInput size={16} />}
              onClick={() => {
                setMoveOpen(false);
                runOnTargets((list) => moveToFolder(list, f.id));
              }}
            >
              {f.name}
            </MenuItem>
          ))}
      </PortalMenu>

      {/* Menu « Plus d'actions » (portail, non coupé) */}
      <PortalMenu
        open={moreOpen}
        anchorRef={moreAnchorRef}
        onClose={() => setMoreOpen(false)}
      >
        <MenuLabel>
          {targets.length > 0
            ? `${targets.length} message(s) sélectionné(s)`
            : "Actions"}
        </MenuLabel>
        <MenuItem
          disabled={targets.length === 0}
          title={targets.length === 0 ? MULTI_HINT : undefined}
          icon={<MailOpen size={16} />}
          onClick={() => {
            runOnTargets((list) => markRead(list, true));
            setMoreOpen(false);
          }}
        >
          Marquer comme lu
        </MenuItem>
        <MenuItem
          disabled={targets.length === 0}
          title={targets.length === 0 ? MULTI_HINT : undefined}
          icon={<Mail size={16} />}
          onClick={() => {
            runOnTargets((list) => markRead(list, false));
            setMoreOpen(false);
          }}
        >
          Marquer comme non lu
        </MenuItem>
        <MenuItem
          disabled={targets.length === 0}
          title={targets.length === 0 ? MULTI_HINT : undefined}
          icon={<Star size={16} />}
          onClick={() => {
            runOnTargets(toggleStars);
            setMoreOpen(false);
          }}
        >
          Favori (étoile)
        </MenuItem>

        <MenuSeparator />

        <MenuItem
          disabled={!single}
          title={!single ? SINGLE_HINT : undefined}
          icon={<Printer size={16} />}
          onClick={() => {
            if (single) printMessage(single);
            setMoreOpen(false);
          }}
        >
          Imprimer
        </MenuItem>
        <MenuItem
          disabled={!single}
          title={!single ? SINGLE_HINT : undefined}
          icon={<FileDown size={16} />}
          onClick={() => {
            if (single) {
              downloadEml(single).catch((e: Error) => showToast(e.message, "error"));
            }
            setMoreOpen(false);
          }}
        >
          Télécharger (.eml)
        </MenuItem>
        <MenuItem
          disabled={!single}
          title={!single ? SINGLE_HINT : undefined}
          icon={<Code size={16} />}
          onClick={() => {
            setSourceMsg(single);
            setMoreOpen(false);
          }}
        >
          Afficher la source
        </MenuItem>

        <MenuSeparator />

        <MenuItem
          danger
          disabled={!single}
          title={!single ? SINGLE_HINT : undefined}
          icon={<Ban size={16} />}
          onClick={() => {
            setBlockTarget(single);
            setMoreOpen(false);
          }}
        >
          Bloquer l&apos;expéditeur
        </MenuItem>
      </PortalMenu>

      <MailSourceModal message={sourceMsg} onClose={() => setSourceMsg(null)} />

      <MailConfirmModal
        isOpen={!!blockTarget}
        title={`Bloquer ${blockTarget?.from.email || "cet expéditeur"} ?`}
        destructive
        confirmLabel="Bloquer et signaler"
        onCancel={() => setBlockTarget(null)}
        onConfirm={async () => {
          const m = blockTarget;
          setBlockTarget(null);
          if (m) await blockSender(m);
        }}
      />
    </div>
  );
}

"use client";

import {
  Trash2,
  Archive,
  ShieldAlert,
  Reply,
  ReplyAll,
  Forward,
  Flag,
  FolderInput,
  MoreHorizontal,
} from "lucide-react";

interface MailActionBarProps {
  /** Au moins un message ciblé (sélection ou cases cochées). */
  hasTarget: boolean;
  /** Un seul message ouvert (pour répondre / transférer). */
  hasSingle: boolean;
  flagged?: boolean;
  onDelete: () => void;
  onArchive: () => void;
  onSpam: () => void;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  onFlag: () => void;
  onMove: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onMore: (e: React.MouseEvent<HTMLButtonElement>) => void;
  selectedCount?: number;
}

const HINT = "Sélectionnez un seul message";
const BASE = "rounded-lg p-2 transition-colors hover:bg-subtle";

// Hors du composant : recréé à chaque affichage, le bouton perdrait sa place
// et le menu qui s'y accroche s'ouvrirait dans le coin de l'écran.
function Btn({
  onClick,
  title,
  disabled,
  children,
  className = "",
}: {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  title: string;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`${BASE} ${disabled ? "cursor-not-allowed opacity-30" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export default function MailActionBar({
  hasTarget,
  hasSingle,
  flagged = false,
  onDelete,
  onArchive,
  onSpam,
  onReply,
  onReplyAll,
  onForward,
  onFlag,
  onMove,
  onMore,
  selectedCount = 0,
}: MailActionBarProps) {
  return (
    <div
      className="flex items-center -mx-2 h-[34px] flex-shrink-0 overflow-x-auto"
    >
      <Btn
        onClick={onDelete}
        title={hasTarget ? "Supprimer" : HINT}
        disabled={!hasTarget}
        className="hover:text-red-500"
      >
        <Trash2 size={18} />
      </Btn>
      <Btn onClick={onArchive} title={hasTarget ? "Archiver" : HINT} disabled={!hasTarget}>
        <Archive size={18} />
      </Btn>
      <Btn
        onClick={onSpam}
        title={hasTarget ? "Marquer comme spam" : HINT}
        disabled={!hasTarget}
      >
        <ShieldAlert size={18} />
      </Btn>

      <span className="mx-1 w-px h-5 bg-line" />

      <Btn onClick={onReply} title={hasSingle ? "Répondre" : HINT} disabled={!hasSingle}>
        <Reply size={18} />
      </Btn>
      <Btn
        onClick={onReplyAll}
        title={hasSingle ? "Répondre à tous" : HINT}
        disabled={!hasSingle}
      >
        <ReplyAll size={18} />
      </Btn>
      <Btn onClick={onForward} title={hasSingle ? "Transférer" : HINT} disabled={!hasSingle}>
        <Forward size={18} />
      </Btn>

      <span className="mx-1 w-px h-5 bg-line" />

      <Btn onClick={onFlag} title={hasTarget ? "Favori" : HINT} disabled={!hasTarget}>
        <Flag
          size={18}
          className={flagged ? "text-accent-text" : ""}
          fill={flagged ? "currentColor" : "none"}
        />
      </Btn>
      <Btn onClick={onMove} title={hasTarget ? "Déplacer vers" : HINT} disabled={!hasTarget}>
        <FolderInput size={18} />
      </Btn>
      <button
        type="button"
        title="Plus d'actions"
        onClick={onMore}
        className={BASE}
      >
        <MoreHorizontal size={18} />
      </button>

      {selectedCount > 0 && (
        <span
          className="ml-auto mr-1 flex-none px-2 py-0.5 rounded-full text-xs font-medium bg-accent-soft text-accent-text"
        >
          {selectedCount} sélectionné{selectedCount > 1 ? "s" : ""}
        </span>
      )}
    </div>
  );
}

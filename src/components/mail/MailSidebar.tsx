"use client";

import { useState } from "react";
import { PenLine } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { openSettings } from "@/lib/settingsLink";
import { useMail } from "@/context/MailContext";
import type { MailFolderNode } from "@/types/mail";
import { FOLDER_ICONS } from "@/lib/mail/constants";
import MailAccountTree from "./MailAccountTree";
import MailQuota from "./MailQuota";
import MailFolderModal, { type FolderModalMode } from "./MailFolderModal";
import MailConfirmModal from "./MailConfirmModal";

interface MailSidebarProps {
  collapsed?: boolean;
  /** Après un choix dans la colonne : referme le tiroir sur téléphone. */
  onNavigate?: () => void;
}

export default function MailSidebar({
  collapsed = false,
  onNavigate = () => undefined,
}: MailSidebarProps) {
  const {
    accounts,
    activeAccountId,
    selectAccount,
    folderTree,
    unreadCounts,
    totalUnread,
    selectedFolderId,
    selectFolder,
    openCompose,
    moveToFolder,
    messages,
    folders,
    createFolder,
    removeFolder,
    renameFolder,
    emptyTrash,
    countFolderMessages,
    quota,
    quotaLoading,
    selectAccountFolder,
    treeByAccount,
    unreadByAccount,
    totalUnreadByAccount,
  } = useMail();

  const [folderModal, setFolderModal] = useState<{
    mode: FolderModalMode;
    folder: MailFolderNode | null;
    parentId?: string | null;
  } | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState<MailFolderNode | null>(null);
  const [emptyCount, setEmptyCount] = useState<number | null>(null);
  const [emptying, setEmptying] = useState(false);

  /** Dossiers masqués dans les réglages (Courrier, Dossiers). */
  const { hiddenFolders } = useSettings().settings.mail;
  const visibleFolders = (nodes: MailFolderNode[]): MailFolderNode[] =>
    nodes
      .filter((n) => !hiddenFolders.includes(n.id))
      .map((n) => ({ ...n, children: visibleFolders(n.children) }));

  const handleDropMessage = (messageId: string, folderId: string) => {
    const message = messages.find((m) => m.id === messageId);
    if (!message) return;
    moveToFolder(message, folderId);
  };

  const handleFolderContext = (
    node: MailFolderNode,
    action: "rename" | "delete" | "empty" | "subfolder"
  ) => {
    if (action === "subfolder") {
      // S'assure que le compte du dossier parent est actif (createFolder cible
      // le compte actif), puis ouvre la création avec le parent pré-réglé.
      selectAccount(node.accountId);
      setFolderModal({ mode: "create", folder: null, parentId: node.id });
      return;
    }
    if (action === "empty") {
      setConfirmEmpty(node);
      setEmptyCount(null);
      countFolderMessages(node.id)
        .then(setEmptyCount)
        .catch(() => setEmptyCount(null));
      return;
    }
    setFolderModal({ mode: action, folder: node });
  };

  // ---- Mode rail (replié) : icônes uniquement ----
  if (collapsed) {
    const systemNodes = visibleFolders(folderTree).filter(
      (n) => n.folderType !== "custom"
    );
    return (
      <aside
        className="flex flex-col h-full w-16 flex-shrink-0 border-r bg-surface border-line text-ink"
      >
        <div className="p-2 flex justify-center ">
          <button
            type="button"
            onClick={() => openCompose()}
            title="Nouveau courriel"
            className="p-2.5 bg-accent hover:bg-accent-strong text-white rounded-lg transition-colors"
          >
            <PenLine size={18} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-2 flex flex-col items-center gap-1">
          {systemNodes.map((node) => {
            const Icon = FOLDER_ICONS[node.folderType];
            const selected = node.id === selectedFolderId;
            const unread = unreadCounts[node.id] ?? 0;
            return (
              <button
                key={node.id}
                type="button"
                title={node.name}
                onClick={() => selectFolder(node.id)}
                className={`relative p-2.5 rounded-lg transition-colors ${
                  selected
                    ? "bg-accent-soft text-accent-text"
                    : "hover:bg-subtle"
                }`}
              >
                <Icon size={18} />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white text-[10px] font-semibold flex items-center justify-center">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <MailQuota
          collapsed
          usedMb={quota?.usedMb ?? null}
          quotaMb={quota?.quotaMb ?? null}
          loading={quotaLoading}
        />
      </aside>
    );
  }

  // ---- Mode complet ----
  return (
    <>
    <aside
      className="flex flex-col h-full w-[260px] md:w-[244px] flex-shrink-0 border-r bg-surface border-line text-ink"
    >
      <div className="p-3 pt-4">
        <button
          type="button"
          onClick={() => {
            openCompose();
            onNavigate();
          }}
          className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 bg-accent hover:bg-accent-strong text-white rounded-[10px] text-sm font-semibold transition-colors"
        >
          <PenLine size={18} />
          <span>Nouveau courriel</span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-2 space-y-1">
        {accounts.length === 0 && (
          <div className="p-4 text-center text-sm opacity-60">
            <p>Aucun compte configuré.</p>
            <button type="button" onClick={() => openSettings("comptes")} className="text-accent-text hover:underline">
              Ajouter un compte
            </button>
          </div>
        )}

        {accounts.map((account) => {
          const isActive = account.id === activeAccountId;
          return (
            <div key={account.id}>
              <MailAccountTree
                account={account}
                isActive={isActive}
                folderTree={
                  visibleFolders(
                    isActive ? folderTree : treeByAccount[account.id] ?? []
                  )
                }
                unreadCounts={
                  isActive ? unreadCounts : unreadByAccount[account.id] ?? {}
                }
                totalUnread={
                  isActive
                    ? totalUnread
                    : totalUnreadByAccount[account.id] ?? 0
                }
                selectedFolderId={selectedFolderId}
                onSelectAccount={() => selectAccount(account.id)}
                onSelectFolder={(folderId) => {
                  if (isActive) selectFolder(folderId);
                  else selectAccountFolder(account.id, folderId);
                  onNavigate();
                }}
                onDropMessage={handleDropMessage}
                onCreateFolder={() => {
                  selectAccount(account.id);
                  setFolderModal({ mode: "create", folder: null });
                }}
                onFolderContext={handleFolderContext}
              />
            </div>
          );
        })}
      </nav>

      <MailQuota
        usedMb={quota?.usedMb ?? null}
        quotaMb={quota?.quotaMb ?? null}
        loading={quotaLoading}
      />
    </aside>

    <MailFolderModal
      isOpen={!!folderModal}
      mode={folderModal?.mode ?? "create"}
      folder={folderModal?.folder ?? null}
      presetParentId={folderModal?.parentId ?? null}
      folders={folders}
      onClose={() => setFolderModal(null)}
      onCreate={createFolder}
      onRename={renameFolder}
      onDelete={removeFolder}
    />

    <MailConfirmModal
      isOpen={!!confirmEmpty}
      title="Vider la corbeille"
      destructive
      confirmLabel="Vider"
      loading={emptying}

      message={`${
        emptyCount ? `Les ${emptyCount} message(s)` : "Tous les messages"
      } de la corbeille seront supprimés définitivement, y compris sur votre serveur de messagerie. Action irréversible.`}
      onCancel={() => setConfirmEmpty(null)}
      onConfirm={async () => {
        setEmptying(true);
        try {
          if (confirmEmpty) await emptyTrash(confirmEmpty.accountId);
        } finally {
          setEmptying(false);
          setConfirmEmpty(null);
        }
      }}
    />
    </>
  );
}

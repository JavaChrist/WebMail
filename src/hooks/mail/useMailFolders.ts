"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auth } from "@/config/firebase";
import type { MailFolder, MailFolderNode } from "@/types/mail";
import {
  buildFolderTree,
  createDefaultFolders,
  createFolder as createFolderService,
  deleteFolder as deleteFolderService,
  getFoldersByAccount,
  updateFolder as updateFolderService,
} from "@/lib/mail/folderService";
import { countMessages } from "@/lib/mail/messageService";
import { SYSTEM_FOLDER_TYPES } from "@/lib/mail/constants";

type Counts = Record<string, number>;

/** Charge les dossiers d'un compte et crée les dossiers système manquants. */
async function loadFolders(accountId: string): Promise<MailFolder[]> {
  const folders = await getFoldersByAccount(accountId);
  const uid = auth.currentUser?.uid;
  const complete = SYSTEM_FOLDER_TYPES.every((type) =>
    folders.some((f) => f.folderType === type)
  );
  return complete || !uid ? folders : createDefaultFolders(uid, accountId);
}

async function loadCounts(folders: MailFolder[]): Promise<Counts> {
  const entries = await Promise.all(
    folders.map(async (f) => [f.id, await countMessages(f.id, true)] as const)
  );
  return Object.fromEntries(entries);
}

/** Dossiers et compteurs de non lus de tous les comptes. */
export function useMailFolders(accountIds: string[], activeAccountId: string | null) {
  const [foldersByAccount, setFolders] = useState<Record<string, MailFolder[]>>({});
  const [unreadByAccount, setUnread] = useState<Record<string, Counts>>({});
  const [loading, setLoading] = useState(false);

  const idsKey = accountIds.join(",");

  /** Recharge un compte, ou tous si `accountId` est omis. */
  const reload = useCallback(
    async (accountId?: string) => {
      const ids = accountId ? [accountId] : idsKey.split(",").filter(Boolean);
      await Promise.all(
        ids.map(async (id) => {
          try {
            const folders = await loadFolders(id);
            setFolders((prev) => ({ ...prev, [id]: folders }));
            const counts = await loadCounts(folders);
            setUnread((prev) => ({ ...prev, [id]: counts }));
          } catch (error) {
            console.error("Erreur lors du chargement des dossiers:", error);
          }
        })
      );
    },
    [idsKey]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  /** Ajuste un compteur sans relire la base (retour immédiat à l'écran). */
  const adjustUnread = useCallback(
    (accountId: string, folderId: string, delta: number) => {
      setUnread((prev) => {
        const counts = prev[accountId] ?? {};
        const next = Math.max(0, (counts[folderId] ?? 0) + delta);
        return { ...prev, [accountId]: { ...counts, [folderId]: next } };
      });
    },
    []
  );

  const treeByAccount = useMemo(() => {
    const trees: Record<string, MailFolderNode[]> = {};
    for (const id of Object.keys(foldersByAccount)) {
      trees[id] = buildFolderTree(foldersByAccount[id]);
    }
    return trees;
  }, [foldersByAccount]);

  const totalUnreadByAccount = useMemo(() => {
    // Seule la réception compte : un spam non lu n'est pas un message à lire.
    const totals: Record<string, number> = {};
    for (const [id, folders] of Object.entries(foldersByAccount)) {
      totals[id] = folders
        .filter((f) => f.folderType === "inbox" || f.folderType === "custom")
        .reduce((sum, f) => sum + (unreadByAccount[id]?.[f.id] ?? 0), 0);
    }
    return totals;
  }, [foldersByAccount, unreadByAccount]);

  const folderMap = useMemo(() => {
    const map: Record<string, MailFolder> = {};
    Object.values(foldersByAccount)
      .flat()
      .forEach((f) => {
        map[f.id] = f;
      });
    return map;
  }, [foldersByAccount]);

  const activeRef = useRef(activeAccountId);
  useEffect(() => {
    activeRef.current = activeAccountId;
  }, [activeAccountId]);

  const createFolder = useCallback(
    async (name: string, parentFolderId: string | null = null) => {
      const user = auth.currentUser;
      const accountId = activeRef.current;
      if (!user || !accountId) return;
      await createFolderService({
        userId: user.uid,
        accountId,
        name,
        parentFolderId,
        folderType: "custom",
      });
      await reload(accountId);
    },
    [reload]
  );

  const renameFolder = useCallback(
    async (folderId: string, name: string) => {
      await updateFolderService(folderId, { name });
      await reload(folderMap[folderId]?.accountId);
    },
    [reload, folderMap]
  );

  const removeFolder = useCallback(
    async (folderId: string) => {
      await deleteFolderService(folderId);
      await reload(folderMap[folderId]?.accountId);
    },
    [reload, folderMap]
  );

  return {
    foldersByAccount,
    treeByAccount,
    unreadByAccount,
    totalUnreadByAccount,
    folderMap,
    loading,
    reload,
    adjustUnread,
    createFolder,
    renameFolder,
    removeFolder,
  };
}

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ComposeDraft,
  ComposePrefill,
  FolderType,
  MailAccount,
  MailFolder,
  MailFolderNode,
  MailMessage,
  MailSummary,
} from "@/types/mail";
import { useMailAccounts } from "@/hooks/mail/useMailAccounts";
import { useMailFolders } from "@/hooks/mail/useMailFolders";
import { useMailMessages, type MessagePatch } from "@/hooks/mail/useMailMessages";
import { useMailCompose } from "@/hooks/mail/useMailCompose";
import { useMailQuota, type MailQuota } from "@/hooks/mail/useMailQuota";
import { useSummaries } from "@/hooks/mail/useSummaries";
import { useSettings } from "@/context/SettingsContext";
import { useMailSearch } from "@/hooks/mail/useMailSearch";
import { apiJson } from "@/lib/mail/apiClient";
import type { Settings } from "@/lib/settings";
import { auth } from "@/config/firebase";
import { setBadge, unreadTotal } from "@/lib/badge";
import { MESSAGES_EVENT, OPEN_MESSAGE_EVENT } from "@/lib/settingsLink";
import { addBlockedSender } from "@/lib/mail/accountService";
import { buildFromDraft, buildReply, parseMailto, type ReplyMode } from "@/lib/mail/compose";
import { listsSender } from "@/lib/mail/rules";
import { filterMessages, neighbour, type ListFilter } from "@/lib/mail/listFilter";
import type { MessageAction } from "@/lib/mail/messageActions";
import {
  countMessages,
  emptyTrash as emptyTrashService,
  getMessage,
  runMessageAction,
  saveDraft as saveDraftService,
} from "@/lib/mail/messageService";
import { askConfirm } from "@/lib/dialogs";

const AUTO_SYNC_MS = 5 * 60 * 1000;
/** À l'ouverture, on synchronise si la dernière synchro est plus ancienne. */
const STALE_MS = 2 * 60 * 1000;
/** Passes enchaînées pour importer l'historique d'un compte. */
const MAX_SYNC_PASSES = 20;
/** Réglage « marquer comme lu après 5 secondes ». */
const READ_DELAY_MS = 5000;

export type MailViewMode = Settings["mail"]["layout"];

/** Une action porte sur un message ou sur une sélection. */
type Targets = MailMessage | MailMessage[];
const toList = (targets: Targets) => (Array.isArray(targets) ? targets : [targets]);

interface ToastState {
  message: string;
  type: "success" | "error";
}

interface MailContextValue {
  accounts: ReturnType<typeof useMailAccounts>["accounts"];
  activeAccount: ReturnType<typeof useMailAccounts>["activeAccount"];
  activeAccountId: string | null;
  accountsLoading: boolean;
  selectAccount: (id: string) => Promise<void>;
  reloadAccounts: () => Promise<void>;

  folders: MailFolder[];
  folderTree: MailFolderNode[];
  unreadCounts: Record<string, number>;
  totalUnread: number;
  foldersLoading: boolean;
  createFolder: (name: string, parentId?: string | null) => Promise<void>;
  renameFolder: (folderId: string, name: string) => Promise<void>;
  removeFolder: (folderId: string) => Promise<void>;

  selectedFolderId: string | null;
  selectFolder: (folderId: string) => void;
  selectAccountFolder: (accountId: string, folderId: string) => void;

  treeByAccount: Record<string, MailFolderNode[]>;
  unreadByAccount: Record<string, Record<string, number>>;
  totalUnreadByAccount: Record<string, number>;
  folderMap: Record<string, MailFolder>;

  messages: MailMessage[];
  messagesLoading: boolean;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  reloadMessages: () => Promise<unknown>;
  hasMoreMessages: boolean;
  loadMoreMessages: () => Promise<unknown>;
  listFilter: ListFilter;
  setListFilter: (filter: ListFilter) => void;
  /** Messages du dossier après filtrage, tels que la liste les affiche. */
  listedMessages: MailMessage[];

  searchActive: boolean;
  searchResults: MailMessage[];
  searchLoading: boolean;

  selectedMessage: MailMessage | null;
  openMessage: (message: MailMessage) => void;
  closeMessage: () => void;
  /** Ouvre le message au-dessus (-1) ou au-dessous (1) dans la liste affichée. */
  openNeighbour: (step: -1 | 1) => Promise<void>;
  hasPrevious: boolean;
  hasNext: boolean;
  markRead: (targets: Targets, read: boolean) => Promise<void>;
  setStarred: (targets: Targets, starred: boolean) => Promise<void>;
  moveToFolder: (targets: Targets, folderId: string) => Promise<void>;
  archiveMessage: (targets: Targets) => Promise<void>;
  trashMessage: (targets: Targets) => Promise<void>;
  spamMessage: (targets: Targets) => Promise<void>;
  notSpam: (message: MailMessage) => Promise<void>;
  blockSender: (message: MailMessage) => Promise<void>;
  emptyTrash: (accountId: string) => Promise<void>;
  /** Demande le résumé d'un message à l'assistant IA. */
  summarize: (message: MailMessage) => Promise<void>;
  /** Message en cours de résumé. */
  summarizing: string | null;
  countFolderMessages: (folderId: string) => Promise<number>;

  composeDraft: ComposeDraft | null;
  openCompose: (prefill?: ComposePrefill) => void;
  openDraft: (message: MailMessage) => void;
  /** Ouvre une réponse ou un transfert du message. */
  openReply: (message: MailMessage, mode: ReplyMode) => void;
  closeCompose: () => void;
  updateDraft: ReturnType<typeof useMailCompose>["updateDraft"];
  /**
   * Enregistre le brouillon et ferme la fenêtre ; faux en cas d'échec. Avec un
   * message en paramètre (envoi échoué), la fenêtre ouverte n'est pas touchée.
   */
  saveDraft: (failed?: ComposeDraft) => Promise<boolean>;
  discardDraft: (id: string) => Promise<void>;

  syncing: boolean;
  syncAccounts: () => Promise<void>;

  quota: MailQuota | null;
  quotaLoading: boolean;
  quotaChecked: boolean;
  refreshQuota: () => void;

  viewMode: MailViewMode;
  setViewMode: (mode: MailViewMode) => void;

  toast: ToastState | null;
  showToast: (message: string, type?: "success" | "error") => void;
}

const MailContext = createContext<MailContextValue | undefined>(undefined);

const NO_FOLDERS: MailFolder[] = [];
const NO_MESSAGES: MailMessage[] = [];
const NO_TREE: MailFolderNode[] = [];
const NO_COUNTS: Record<string, number> = {};

interface MailProviderProps {
  children: React.ReactNode;
  /** Message à ouvrir au chargement (lien « /email?emailId=… »). */
  initialMessageId?: string | null;
  /** Adresse à qui écrire au chargement (lien « /email?to=… »). */
  initialRecipient?: string | null;
  /** Lien d'adresse d'un autre site (« mailto:… »), confié à WebMail. */
  initialMailto?: string | null;
}

export function MailProvider({
  children,
  initialMessageId,
  initialRecipient,
  initialMailto,
}: MailProviderProps) {
  const { settings, update: updateSettings } = useSettings();
  const {
    layout: viewMode,
    markRead: markReadMode,
    afterDelete,
    quoteOriginal,
    forwardMode,
    alwaysBcc,
    deleteForever,
    safeSenders,
  } = settings.mail;
  const {
    accounts,
    activeAccount,
    activeAccountId,
    loading: accountsLoading,
    selectAccount,
    reload: reloadAccounts,
  } = useMailAccounts();
  const accountIds = useMemo(() => accounts.map((a) => a.id), [accounts]);

  const foldersApi = useMailFolders(accountIds, activeAccountId);
  const { foldersByAccount, folderMap, adjustUnread } = foldersApi;
  const reloadFolders = foldersApi.reload;
  const folders =
    (activeAccountId && foldersByAccount[activeAccountId]) || NO_FOLDERS;
  const folderTree =
    (activeAccountId && foldersApi.treeByAccount[activeAccountId]) || NO_TREE;
  const unreadCounts =
    (activeAccountId && foldersApi.unreadByAccount[activeAccountId]) || NO_COUNTS;

  // Avant la connexion, la liste des comptes est vide : ne rien effacer.
  const badge = accountsLoading || !auth.currentUser
    ? null
    : unreadTotal(accountIds, foldersApi.unreadByAccount, foldersApi.totalUnreadByAccount);
  useEffect(() => {
    if (badge !== null) setBadge(badge);
  }, [badge]);

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const messagesApi = useMailMessages(activeAccountId, selectedFolderId);
  const { reload: reloadMessages, patch: patchMessages } = messagesApi;

  const [listFilter, setFilter] = useState<ListFilter>("all");
  const [keptIds, setKeptIds] = useState<ReadonlySet<string>>(new Set());
  const setListFilter = useCallback((filter: ListFilter) => {
    setFilter(filter);
    setKeptIds(new Set());
  }, []);
  useEffect(() => setListFilter("all"), [selectedFolderId, setListFilter]);

  const [searchTerm, setSearchTerm] = useState("");
  const searchApi = useMailSearch(searchTerm);
  const { refresh: refreshSearch, patch: patchSearch } = searchApi;

  const { draft: composeDraft, ...composeApi } = useMailCompose();
  const { openCompose: startCompose, closeCompose, updateDraft } = composeApi;
  const quotaApi = useMailQuota(activeAccountId);
  const setViewMode = useCallback(
    (layout: MailViewMode) => updateSettings("mail", { layout }),
    [updateSettings]
  );

  const [selectedMessage, setSelectedMessage] = useState<MailMessage | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      clearTimeout(toastTimer.current);
      setToast({ message, type });
      // Une erreur demande plus de temps de lecture qu'une confirmation.
      toastTimer.current = setTimeout(
        () => setToast(null),
        type === "error" ? 6000 : 3000
      );
    },
    []
  );
  const showError = useCallback(
    (error: unknown, fallback: string) =>
      showToast(error instanceof Error ? error.message : fallback, "error"),
    [showToast]
  );

  // ---------- Sélection du dossier et du message ----------

  /** Dossier (et message) à ouvrir une fois les dossiers du compte chargés. */
  const pendingRef = useRef<{ folderId: string; message?: MailMessage } | null>(null);

  useEffect(() => {
    const pending = pendingRef.current;
    if (pending && folders.some((f) => f.id === pending.folderId)) {
      pendingRef.current = null;
      setSelectedFolderId(pending.folderId);
      setSelectedMessage(pending.message ?? null);
      return;
    }
    setSelectedFolderId((current) => {
      if (current && folders.some((f) => f.id === current)) return current;
      const inbox = folders.find((f) => f.folderType === "inbox") ?? folders[0];
      return inbox?.id ?? null;
    });
  }, [folders]);

  const switchAccount = useCallback(
    async (id: string) => {
      if (id !== activeAccountId) setSelectedMessage(null);
      await selectAccount(id);
    },
    [activeAccountId, selectAccount]
  );

  const selectFolder = useCallback((folderId: string) => {
    setSearchTerm("");
    setSelectedMessage(null);
    setSelectedFolderId(folderId);
  }, []);

  const selectAccountFolder = useCallback(
    (accountId: string, folderId: string) => {
      if (accountId === activeAccountId) return selectFolder(folderId);
      setSearchTerm("");
      pendingRef.current = { folderId };
      switchAccount(accountId);
    },
    [activeAccountId, selectFolder, switchAccount]
  );

  const closeMessage = useCallback(() => {
    setSelectedMessage(null);
    setKeptIds(new Set());
  }, []);

  // ---------- Actions sur les messages ----------

  /** Répercute une modification partout où le message est affiché. */
  const patchEverywhere = useCallback(
    (ids: Set<string>, patch: MessagePatch) => {
      patchMessages(ids, patch);
      patchSearch(ids, patch);
      setSelectedMessage((prev) =>
        prev && ids.has(prev.id) ? (patch ? { ...prev, ...patch } : null) : prev
      );
    },
    [patchMessages, patchSearch]
  );

  const setSummary = useCallback(
    (id: string, summary: MailSummary) => patchEverywhere(new Set([id]), { summary }),
    [patchEverywhere]
  );
  const inInbox =
    !!selectedFolderId && folderMap[selectedFolderId]?.folderType === "inbox";
  const { summarize, summarizing } = useSummaries({
    settings: settings.ai,
    inbox: inInbox ? messagesApi.messages : NO_MESSAGES,
    onSummary: setSummary,
    onError: showError,
  });

  const listedMessages = useMemo(
    () => filterMessages(messagesApi.messages, listFilter, keptIds),
    [messagesApi.messages, listFilter, keptIds]
  );
  /** Messages affichés, pour savoir lesquels entourent le message ouvert. */
  const visibleMessages = searchApi.active ? searchApi.results : listedMessages;
  const openMessageRef = useRef<(message: MailMessage) => void>(() => undefined);

  /**
   * Applique l'action à l'écran tout de suite, puis sur le serveur. En cas
   * d'échec, l'état réel est rechargé et l'erreur affichée.
   */
  const act = useCallback(
    async (
      list: MailMessage[],
      action: MessageAction,
      targetFolderId?: string
    ): Promise<boolean> => {
      if (!list.length) return false;
      const accountId = list[0].accountId;
      const ids = new Set(list.map((m) => m.id));
      const selection = selectedMessage;

      if (action === "read" || action === "unread") {
        const read = action === "read";
        list
          .filter((m) => m.read !== read)
          .forEach((m) => adjustUnread(m.accountId, m.primaryFolderId, read ? -1 : 1));
        patchEverywhere(ids, { read });
      } else if (action === "star" || action === "unstar") {
        patchEverywhere(ids, { starred: action === "star" });
      } else {
        list
          .filter((m) => !m.read)
          .forEach((m) => {
            adjustUnread(m.accountId, m.primaryFolderId, -1);
            if (targetFolderId) adjustUnread(m.accountId, targetFolderId, 1);
          });
        const from = visibleMessages.findIndex((m) => m.id === selection?.id);
        const next =
          afterDelete === "next" && selection && ids.has(selection.id) && from >= 0
            ? [
                ...visibleMessages.slice(from + 1),
                ...visibleMessages.slice(0, from).reverse(),
              ].find((m) => !ids.has(m.id) && !m.isDraft)
            : undefined;
        patchEverywhere(ids, null);
        if (next) openMessageRef.current(next);
      }

      try {
        await runMessageAction(Array.from(ids), action, targetFolderId);
        if (action === "move" || action === "delete") refreshSearch();
        return true;
      } catch (error) {
        showError(error, "L'action a échoué");
        refreshSearch();
        reloadMessages();
        reloadFolders(accountId);
        if (selection && ids.has(selection.id)) setSelectedMessage(selection);
        return false;
      }
    },
    [
      selectedMessage,
      visibleMessages,
      afterDelete,
      adjustUnread,
      patchEverywhere,
      refreshSearch,
      reloadMessages,
      reloadFolders,
      showError,
    ]
  );

  const openMessage = useCallback(
    (message: MailMessage) => {
      setSelectedMessage(message);
      setKeptIds((prev) => new Set(prev).add(message.id));
      if (!message.read && markReadMode === "open") {
        setSelectedMessage({ ...message, read: true });
        act([message], "read");
      }
    },
    [act, markReadMode]
  );
  useEffect(() => {
    openMessageRef.current = openMessage;
  }, [openMessage]);

  const openId = selectedMessage?.id;
  const previous = neighbour(visibleMessages, openId, -1);
  const next = neighbour(visibleMessages, openId, 1);
  // La liste arrive par pages : au bas de la dernière, on charge la suite.
  const canLoadNext =
    !searchApi.active &&
    messagesApi.hasMore &&
    visibleMessages.some((m) => m.id === openId);
  const loadingNextRef = useRef(false);
  const openNeighbour = async (step: -1 | 1) => {
    const target = step < 0 ? previous : next;
    if (target) return openMessage(target);
    if (step < 0 || !canLoadNext || loadingNextRef.current) return;
    loadingNextRef.current = true;
    const list = await messagesApi.loadMore();
    loadingNextRef.current = false;
    // Un autre message a pu être ouvert, ou celui-ci fermé, pendant l'attente.
    if (!list || selectedRef.current?.id !== openId) return;
    const found = neighbour(filterMessages(list, listFilter, keptIds), openId, 1);
    if (found) openMessageRef.current(found);
    else showToast("Pas de message suivant parmi ceux chargés");
  };

  // « Après 5 secondes » : le compte repart à chaque message ouvert. Un message
  // remis en non lu pendant sa lecture le reste.
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  }, [act]);
  const selectedRef = useRef(selectedMessage);
  useEffect(() => {
    selectedRef.current = selectedMessage;
  }, [selectedMessage]);
  const selectedId = selectedMessage?.id;
  useEffect(() => {
    if (!selectedId || markReadMode !== "delay") return;
    const timer = setTimeout(() => {
      const message = selectedRef.current;
      if (message?.id === selectedId && !message.read) actRef.current([message], "read");
    }, READ_DELAY_MS);
    return () => clearTimeout(timer);
  }, [selectedId, markReadMode]);

  const markRead = useCallback(
    async (targets: Targets, read: boolean) => {
      await act(toList(targets), read ? "read" : "unread");
    },
    [act]
  );

  const setStarred = useCallback(
    async (targets: Targets, starred: boolean) => {
      await act(toList(targets), starred ? "star" : "unstar");
    },
    [act]
  );

  const moveToFolder = useCallback(
    async (targets: Targets, folderId: string) => {
      const target = folderMap[folderId];
      const list = toList(targets).filter((m) => m.primaryFolderId !== folderId);
      if (!target || !list.length) return;
      if (list.some((m) => m.accountId !== target.accountId)) {
        showToast("Déplacement entre comptes non pris en charge", "error");
        return;
      }
      if (await act(list, "move", folderId)) {
        showToast(`Déplacé vers ${target.name}`);
      }
    },
    [act, folderMap, showToast]
  );

  /** Dossier système du compte AUQUEL appartiennent les messages. */
  const moveToType = useCallback(
    async (targets: Targets, type: FolderType) => {
      const list = toList(targets);
      const target = foldersByAccount[list[0]?.accountId]?.find(
        (f) => f.folderType === type
      );
      if (target) await moveToFolder(list, target.id);
    },
    [foldersByAccount, moveToFolder]
  );

  const archiveMessage = useCallback(
    (targets: Targets) => moveToType(targets, "archive"),
    [moveToType]
  );
  const spamMessage = useCallback(
    (targets: Targets) => moveToType(targets, "spam"),
    [moveToType]
  );

  /** Corbeille ; définitif si le message y est déjà ou si le réglage le demande. */
  const trashMessage = useCallback(
    async (targets: Targets) => {
      const list = toList(targets);
      const permanent =
        deleteForever ||
        list.every((m) => folderMap[m.primaryFolderId]?.folderType === "trash");
      if (!permanent) return moveToType(list, "trash");
      const label = list.length > 1 ? `ces ${list.length} messages` : "ce message";
      const sure = await askConfirm({
        title: `Supprimer définitivement ${label} ?`,
        confirmLabel: "Supprimer",
        destructive: true,
      });
      if (!sure) return;
      if (await act(list, "delete")) showToast("Supprimé définitivement");
    },
    [act, deleteForever, folderMap, moveToType, showToast]
  );

  /** Remet en réception, et fait confiance à l'expéditeur pour la suite. */
  const notSpam = useCallback(
    async (message: MailMessage) => {
      const email = message.from.email.trim().toLowerCase();
      if (email && !listsSender(safeSenders, email)) {
        updateSettings("mail", { safeSenders: [...safeSenders, email] });
      }
      await moveToType(message, "inbox");
    },
    [moveToType, safeSenders, updateSettings]
  );

  const blockSender = useCallback(
    async (message: MailMessage) => {
      const email = message.from.email.trim();
      try {
        if (email) await addBlockedSender(message.accountId, email);
        // La liste sûre l'emporterait : l'adresse n'y reste pas.
        const address = email.toLowerCase();
        if (safeSenders.includes(address)) {
          updateSettings("mail", { safeSenders: safeSenders.filter((x) => x !== address) });
        }
        await spamMessage(message);
        await reloadAccounts();
        if (email) showToast(`Expéditeur bloqué : ${email}`);
      } catch (error) {
        showError(error, "Blocage non enregistré");
      }
    },
    [spamMessage, reloadAccounts, safeSenders, updateSettings, showToast, showError]
  );

  const emptyTrash = useCallback(
    async (accountId: string) => {
      try {
        const count = await emptyTrashService(accountId);
        setSelectedMessage((prev) =>
          prev && folderMap[prev.primaryFolderId]?.folderType === "trash" ? null : prev
        );
        showToast(count ? `${count} message(s) supprimé(s)` : "Corbeille vidée");
      } catch (error) {
        showError(error, "Erreur lors du vidage de la corbeille");
      }
      refreshSearch();
      await Promise.all([reloadMessages(), reloadFolders(accountId)]);
    },
    [folderMap, refreshSearch, reloadMessages, reloadFolders, showToast, showError]
  );

  // ---------- Rédaction ----------

  const openCompose = useCallback(
    (prefill?: ComposePrefill) => {
      if (!activeAccountId) {
        showToast("Aucun compte email configuré", "error");
        return;
      }
      startCompose(
        activeAccountId,
        // Visible dans le message : on peut le retirer avant l'envoi.
        alwaysBcc && !prefill?.keepBody ? { bcc: alwaysBcc, ...prefill } : prefill
      );
    },
    [activeAccountId, alwaysBcc, startCompose, showToast]
  );

  const openDraft = useCallback(
    (message: MailMessage) => startCompose(message.accountId, buildFromDraft(message)),
    [startCompose]
  );

  const openReply = useCallback(
    (message: MailMessage, mode: ReplyMode) =>
      openCompose(buildReply(message, mode, accounts, quoteOriginal, forwardMode === "attachment")),
    [accounts, openCompose, quoteOriginal, forwardMode]
  );

  const saveDraft = useCallback(async (failed?: ComposeDraft) => {
    const draft = failed ?? composeDraft;
    if (!draft) return false;
    const account = accounts.find((a) => a.id === draft.accountId);
    const target = foldersByAccount[draft.accountId]?.find(
      (f) => f.folderType === "drafts"
    );
    if (!account || !target) {
      showToast("Dossier Brouillons introuvable", "error");
      return false;
    }
    try {
      await saveDraftService(draft, target.id, {
        email: account.email,
        name: account.displayName,
      });
      if (!failed) closeCompose();
      showToast("Brouillon enregistré");
      reloadMessages();
      return true;
    } catch (error) {
      showError(error, "Erreur lors de l'enregistrement du brouillon");
      return false;
    }
  }, [
    composeDraft,
    accounts,
    foldersByAccount,
    closeCompose,
    reloadMessages,
    showToast,
    showError,
  ]);

  const discardDraft = useCallback(
    async (id: string) => {
      try {
        await runMessageAction([id], "delete");
        await reloadMessages();
      } catch (error) {
        showError(error, "Le brouillon n'a pas pu être supprimé");
      }
    },
    [reloadMessages, showError]
  );

  // ---------- Synchronisation ----------

  const syncingRef = useRef(false);
  const activeAccountRef = useRef(activeAccountId);
  useEffect(() => {
    activeAccountRef.current = activeAccountId;
  }, [activeAccountId]);
  const { refreshQuota } = quotaApi;

  // Toujours la liste affichée : le dossier ouvert peut changer en cours de synchro.
  const reloadMessagesRef = useRef(reloadMessages);
  useEffect(() => {
    reloadMessagesRef.current = reloadMessages;
  }, [reloadMessages]);

  useEffect(() => {
    const onMoved = () => {
      reloadMessagesRef.current();
      accountIds.forEach((id) => reloadFolders(id));
    };
    window.addEventListener(MESSAGES_EVENT, onMoved);
    return () => window.removeEventListener(MESSAGES_EVENT, onMoved);
  }, [accountIds, reloadFolders]);

  /** Relève les comptes l'un après l'autre ; un compte en échec n'arrête pas les autres. */
  const runSync = useCallback(
    async (list: MailAccount[], silent: boolean) => {
      if (syncingRef.current || !list.length) return;
      syncingRef.current = true;
      setSyncing(true);
      let total = 0;
      const failures: string[] = [];
      try {
        for (const account of list) {
          try {
            // Première importation : on enchaîne les passes jusqu'à la fin.
            for (let pass = 0; pass < MAX_SYNC_PASSES; pass++) {
              const result = await apiJson<{
                synced: number;
                removed: number;
                pending: boolean;
              }>("/api/mail/sync", { accountId: account.id });
              total += result.synced;
              await Promise.all([
                activeAccountRef.current === account.id && reloadMessagesRef.current(),
                reloadFolders(account.id),
              ]);
              if (!result.pending) break;
            }
          } catch (error) {
            console.error(`Synchronisation échouée (${account.id}):`, error);
            const reason = error instanceof Error ? error.message : "erreur inconnue";
            failures.push(`${account.displayName} : ${reason}`);
          }
        }
        refreshSearch();
        await reloadAccounts();
        if (!silent) {
          if (failures.length) showToast(failures.join(" "), "error");
          else showToast(total ? `${total} nouveau(x) message(s)` : "Messagerie à jour");
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [reloadFolders, reloadAccounts, refreshSearch, showToast]
  );

  /** Le compte affiché d'abord, puis les autres. */
  const syncOrder = useMemo(
    () => [...accounts].sort(
      (a, b) => Number(b.id === activeAccountId) - Number(a.id === activeAccountId)
    ),
    [accounts, activeAccountId]
  );

  const syncAccounts = useCallback(async () => {
    if (!syncOrder.length) {
      showToast("Aucun compte email à synchroniser", "error");
      return;
    }
    await runSync(syncOrder, false);
    refreshQuota();
  }, [syncOrder, runSync, refreshQuota, showToast]);

  // Synchronisation automatique de tous les comptes : à l'ouverture, puis toutes
  // les cinq minutes. La référence évite de réarmer l'intervalle à chaque rendu.
  const autoSyncRef = useRef<(force: boolean) => void>(() => undefined);
  useEffect(() => {
    autoSyncRef.current = (force) => {
      if (document.hidden) return;
      const stale = (a: MailAccount) =>
        Date.now() - (a.lastSyncAt?.getTime() ?? 0) > STALE_MS;
      runSync(force ? syncOrder : syncOrder.filter(stale), true);
    };
  });
  useEffect(() => {
    if (!activeAccountId) return;
    autoSyncRef.current(false);
    const id = setInterval(() => autoSyncRef.current(true), AUTO_SYNC_MS);
    const onVisible = () => autoSyncRef.current(false);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeAccountId]);

  // ---------- Ouverture depuis un lien ----------

  const [linkedId, setLinkedId] = useState(initialMessageId ?? null);
  useEffect(() => {
    const onOpen = (event: Event) => {
      setSearchTerm("");
      setLinkedId((event as CustomEvent<string>).detail);
    };
    window.addEventListener(OPEN_MESSAGE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MESSAGE_EVENT, onOpen);
  }, []);
  useEffect(() => {
    const id = linkedId;
    if (!id || !activeAccountId || !folders.length) return;
    setLinkedId(null);
    getMessage(id)
      .then((message) => {
        if (!message) return showToast("Message introuvable", "error");
        if (!accountIds.includes(message.accountId)) {
          return showToast("Le compte de ce message a été supprimé", "error");
        }
        // Un brouillon s'ouvre dans l'éditeur, comme depuis la liste.
        if (message.isDraft) return openDraft(message);
        if (message.accountId === activeAccountId) {
          setSelectedFolderId(message.primaryFolderId);
        } else {
          pendingRef.current = {
            folderId: message.primaryFolderId,
            message: { ...message, read: message.read || markReadMode === "open" },
          };
          selectAccount(message.accountId);
        }
        openMessage(message);
      })
      .catch(() => showToast("Message introuvable", "error"));
  }, [
    accountIds,
    activeAccountId,
    folders,
    linkedId,
    markReadMode,
    openDraft,
    openMessage,
    selectAccount,
    showToast,
  ]);

  const prefillRef = useRef<ComposePrefill | null>(
    initialMailto ? parseMailto(initialMailto) : initialRecipient ? { to: initialRecipient } : null
  );
  useEffect(() => {
    const prefill = prefillRef.current;
    if (!prefill || !activeAccountId) return;
    prefillRef.current = null;
    openCompose(prefill);
  }, [activeAccountId, openCompose]);

  const value: MailContextValue = {
    accounts,
    activeAccount,
    activeAccountId,
    accountsLoading,
    selectAccount: switchAccount,
    reloadAccounts,

    folders,
    folderTree,
    unreadCounts,
    totalUnread:
      (activeAccountId && foldersApi.totalUnreadByAccount[activeAccountId]) || 0,
    foldersLoading: foldersApi.loading,
    createFolder: foldersApi.createFolder,
    renameFolder: foldersApi.renameFolder,
    removeFolder: foldersApi.removeFolder,

    selectedFolderId,
    selectFolder,
    selectAccountFolder,

    treeByAccount: foldersApi.treeByAccount,
    unreadByAccount: foldersApi.unreadByAccount,
    totalUnreadByAccount: foldersApi.totalUnreadByAccount,
    folderMap,

    messages: messagesApi.messages,
    messagesLoading: messagesApi.loading,
    hasMoreMessages: messagesApi.hasMore,
    loadMoreMessages: messagesApi.loadMore,
    listFilter,
    setListFilter,
    listedMessages,
    searchTerm,
    setSearchTerm,
    reloadMessages,

    searchActive: searchApi.active,
    searchResults: searchApi.results,
    searchLoading: searchApi.loading,

    selectedMessage,
    openMessage,
    closeMessage,
    openNeighbour,
    hasPrevious: !!previous,
    hasNext: !!next || canLoadNext,
    markRead,
    setStarred,
    moveToFolder,
    archiveMessage,
    trashMessage,
    spamMessage,
    notSpam,
    blockSender,
    emptyTrash,
    summarize,
    summarizing,
    countFolderMessages: countMessages,

    composeDraft,
    openCompose,
    openDraft,
    openReply,
    closeCompose,
    updateDraft,
    saveDraft,
    discardDraft,

    syncing,
    syncAccounts,

    quota: quotaApi.quota,
    quotaLoading: quotaApi.quotaLoading,
    quotaChecked: quotaApi.quotaChecked,
    refreshQuota,

    viewMode,
    setViewMode,

    toast,
    showToast,
  };

  return <MailContext.Provider value={value}>{children}</MailContext.Provider>;
}

export function useMail() {
  const ctx = useContext(MailContext);
  if (!ctx) throw new Error("useMail doit être utilisé dans un MailProvider");
  return ctx;
}

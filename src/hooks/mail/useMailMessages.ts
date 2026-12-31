"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MailMessage } from "@/types/mail";
import { listMessagesByFolder } from "@/lib/mail/messageService";

const PAGE_SIZE = 50;

/** Modification locale d'un message ; `null` le retire de la liste. */
export type MessagePatch = Partial<MailMessage> | null;

export function applyPatch(
  list: MailMessage[],
  ids: Set<string>,
  patch: MessagePatch
): MailMessage[] {
  return patch
    ? list.map((m) => (ids.has(m.id) ? { ...m, ...patch } : m))
    : list.filter((m) => !ids.has(m.id));
}

export function useMailMessages(
  accountId: string | null,
  folderId: string | null
) {
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const sizeRef = useRef(PAGE_SIZE);
  // Numéro de la dernière requête : une réponse en retard (dossier quitté
  // entre-temps) ne doit pas remplacer la liste affichée.
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    if (!accountId || !folderId) return;
    try {
      const size = sizeRef.current;
      const list = await listMessagesByFolder(accountId, folderId, size);
      if (request !== requestRef.current) return;
      setMessages(list);
      setHasMore(list.length === size);
      return list;
    } catch (error) {
      console.error("Erreur lors du chargement des messages:", error);
    }
  }, [accountId, folderId]);

  useEffect(() => {
    sizeRef.current = PAGE_SIZE;
    setMessages([]);
    setHasMore(false);
    setLoading(true);
    let cancelled = false;
    load().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  /** Renvoie la liste agrandie (rien en cas d'échec). */
  const loadMore = useCallback(() => {
    sizeRef.current += PAGE_SIZE;
    return load();
  }, [load]);

  const patch = useCallback((ids: Set<string>, value: MessagePatch) => {
    setMessages((prev) => applyPatch(prev, ids, value));
  }, []);

  return { messages, loading, hasMore, loadMore, reload: load, patch };
}

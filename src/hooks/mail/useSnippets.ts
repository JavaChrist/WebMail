"use client";

import { useEffect, useSyncExternalStore } from "react";
import { auth } from "@/config/firebase";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import type {
  SignatureDefaults,
  Snippet,
  SnippetInput,
} from "@/lib/mail/snippets";

interface State {
  uid: string | null;
  status: "idle" | "loading" | "ready" | "error";
  snippets: Snippet[];
  defaults: SignatureDefaults;
}
type Answer = Pick<State, "snippets" | "defaults">;

/** Partagé entre les réglages et la rédaction : une seule lecture du serveur. */
const EMPTY: State = { uid: null, status: "idle", snippets: [], defaults: {} };
let state = EMPTY;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function load() {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  if (state.uid === uid && (state.status === "loading" || state.status === "ready")) return;
  set({ ...EMPTY, uid, status: "loading" });
  try {
    const answer = (await (await apiFetch("/api/mail/snippets")).json()) as Answer;
    if (state.uid === uid) set({ uid, status: "ready", ...answer });
  } catch (error) {
    console.error("Signatures non chargées:", error);
    if (state.uid === uid) set({ ...EMPTY, uid, status: "error" });
  }
}

async function change(body: unknown) {
  const uid = auth.currentUser?.uid ?? null;
  const answer = await apiJson<Answer>("/api/mail/snippets", body);
  set({ uid, status: "ready", ...answer });
}

export const saveSnippet = (save: SnippetInput) => change({ save });
export const removeSnippet = (id: string) => change({ remove: id });
export const saveDefaults = (defaults: SignatureDefaults) => change({ defaults });

export function useSnippets(): State {
  const current = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    load();
  }, []);
  return current;
}

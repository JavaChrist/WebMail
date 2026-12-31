"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Saisies en cours dans l'application : la mise à jour attend leur fin. */
let active = 0;
const listeners = new Set<() => void>();

function change(delta: number) {
  active += delta;
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** À appeler par toute fenêtre de saisie, avec `true` tant qu'elle est ouverte. */
export function useUnsavedWork(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    change(1);
    return () => change(-1);
  }, [isOpen]);
}

export function useHasUnsavedWork(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => active > 0,
    () => false
  );
}

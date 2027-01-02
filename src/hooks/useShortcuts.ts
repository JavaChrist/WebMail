"use client";

import { useEffect, useRef } from "react";
import type { ShortcutId } from "@/lib/shortcuts";

type Handlers = Partial<Record<ShortcutId, () => void>>;

interface Entry {
  handlers: Handlers;
  priority: number;
}

/** Actions proposées par ce qui est affiché. */
const entries = new Set<Entry>();

/**
 * Propose des actions au clavier tant que le composant est affiché. Entre deux
 * composants qui proposent la même, la plus haute priorité l'emporte.
 */
export function useShortcuts(handlers: Handlers, priority = 0) {
  const entry = useRef<Entry>({ handlers, priority });
  useEffect(() => {
    entry.current.handlers = handlers;
    entry.current.priority = priority;
  });
  useEffect(() => {
    const own = entry.current;
    entries.add(own);
    return () => {
      entries.delete(own);
    };
  }, []);
}

export function shortcutHandler(ids: ShortcutId[]): (() => void) | undefined {
  return [...entries]
    .sort((a, b) => b.priority - a.priority)
    .flatMap(({ handlers }) => ids.map((id) => handlers[id]))
    .find(Boolean);
}

let listener: ((e: KeyboardEvent) => void) | null = null;

export function setShortcutListener(next: ((e: KeyboardEvent) => void) | null) {
  listener = next;
}

/** Frappe reçue dans le cadre d'un message, qui ne remonte pas à la page. */
export const forwardKeyDown = (e: KeyboardEvent) => listener?.(e);

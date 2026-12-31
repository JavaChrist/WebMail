"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";

/**
 * Envoi différé, pour pouvoir l'annuler. Rien ne se perd en route : le message
 * part tout de suite si le courrier est quitté, ou si l'application passe en
 * arrière-plan sur un téléphone, où les minuteries s'arrêtent.
 */
export function useOutbox<T>(deliver: (job: T, unmounted: () => boolean) => Promise<void>) {
  const [left, setLeft] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const job = useRef<T | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const gone = useRef(false);
  const deliverRef = useRef(deliver);
  useEffect(() => {
    deliverRef.current = deliver;
  });

  const busy = left !== null || sending;
  useUnsavedWork(busy);

  const take = useCallback(() => {
    clearInterval(timer.current);
    const current = job.current;
    job.current = null;
    setLeft(null);
    return current;
  }, []);

  const sendNow = useCallback(async () => {
    const current = take();
    if (!current) return;
    setSending(true);
    try {
      await deliverRef.current(current, () => gone.current);
    } finally {
      setSending(false);
    }
  }, [take]);

  const schedule = useCallback(
    (next: T, seconds: number) => {
      // Un message déjà en attente part : on n'annule que le dernier.
      sendNow();
      job.current = next;
      const end = Date.now() + seconds * 1000;
      setLeft(seconds);
      timer.current = setInterval(() => {
        const rest = Math.ceil((end - Date.now()) / 1000);
        if (rest <= 0) sendNow();
        else setLeft(rest);
      }, 250);
    },
    [sendNow]
  );

  useEffect(() => {
    gone.current = false;
    const onHide = () => {
      // Sur ordinateur, un onglet masqué continue de compter.
      if (
        document.visibilityState === "hidden" &&
        window.matchMedia("(pointer: coarse)").matches
      ) {
        sendNow();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      gone.current = true;
      sendNow();
    };
  }, [sendNow]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return { left, sending, schedule, sendNow, cancel: take };
}

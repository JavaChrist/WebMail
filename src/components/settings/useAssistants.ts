"use client";

import { useCallback, useEffect, useState } from "react";
import type { Activity, Connection, Right } from "@/lib/connector/rights";
import { askConfirm } from "@/lib/dialogs";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import type { SectionProps } from "./sections";

interface Answer {
  connections: Connection[];
  activity: Activity[];
  /** Droits coupés sur le serveur pour tous les assistants. */
  locked: Right[];
  key?: string;
}

/** Assistants connectés à WebMail, communs aux deux fiches des réglages. */
export function useAssistants(showToast: SectionProps["showToast"]) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [address, setAddress] = useState("");

  useEffect(() => {
    let cancelled = false;
    setAddress(`${window.location.origin}/mcp`);
    apiFetch("/api/connector/grants")
      .then((res) => res.json())
      .then((body: Answer) => {
        if (!cancelled) setAnswer(body);
      })
      .catch(() => {
        if (!cancelled) showToast("Les assistants connectés n'ont pas pu être lus", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  /** Réponse du serveur, ou `null` après avoir affiché l'erreur. */
  const change = useCallback(
    async (body: Record<string, unknown>): Promise<Answer | null> => {
      try {
        const answer = await apiJson<Answer>("/api/connector/grants", body);
        setAnswer(answer);
        return answer;
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Une erreur est survenue", "error");
        return null;
      }
    },
    [showToast]
  );

  const disconnect = async ({ id, name, kind }: Connection) => {
    const ok = await askConfirm({
      title: `Déconnecter ${name} ?`,
      message:
        kind === "key"
          ? `La clé de ${name} ne marchera plus. Pour le reconnecter, il faudra en créer une autre.`
          : `${name} n'aura plus accès à vos emails, votre agenda et vos contacts.`,
      confirmLabel: "Déconnecter",
      destructive: true,
    });
    if (ok && (await change({ remove: id }))) showToast(`${name} est déconnecté`);
  };

  return {
    connections: answer?.connections ?? null,
    activity: answer?.activity ?? [],
    locked: answer?.locked ?? [],
    address,
    change,
    disconnect,
  };
}

export type Assistants = ReturnType<typeof useAssistants>;

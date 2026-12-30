"use client";

import { useCallback, useState } from "react";
import type { ComposeDraft, ComposePrefill } from "@/types/mail";

export function useMailCompose() {
  const [draft, setDraft] = useState<ComposeDraft | null>(null);

  const openCompose = useCallback(
    (defaultAccountId: string, prefill?: ComposePrefill) => {
      setDraft({
        accountId: defaultAccountId,
        to: "",
        cc: "",
        bcc: "",
        subject: "",
        body: "",
        ...prefill,
      });
    },
    []
  );

  const closeCompose = useCallback(() => setDraft(null), []);

  const updateDraft = useCallback((patch: Partial<ComposeDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  return { draft, openCompose, closeCompose, updateDraft };
}

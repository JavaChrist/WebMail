"use client";

import { Languages, Loader2, Undo2, X } from "lucide-react";
import type { useMessageTranslation } from "@/hooks/mail/useMessageTranslation";
import { MESSAGE_BUTTON } from "./ReadAloudButton";

/** Traduire le message ouvert, suivre l'avancement, puis revenir à l'original. */
export default function TranslateButton({
  translation: { active, loading, progress, translate, showOriginal },
  lang,
  onClick,
}: {
  translation: ReturnType<typeof useMessageTranslation>;
  lang: string;
  /** Avant tout changement du texte affiché. */
  onClick: () => void;
}) {
  const icon = "flex-none text-accent-text";
  const run = (action: () => void) => () => {
    onClick();
    action();
  };
  if (loading) {
    return (
      <button
        type="button"
        title="Annuler la traduction"
        aria-label={`Traduction, ${progress} %. Annuler`}
        onClick={run(showOriginal)}
        className={`${MESSAGE_BUTTON} bg-accent-soft tabular-nums`}
      >
        <Loader2 size={16} className={`${icon} animate-spin`} />
        {progress} %
        <X size={15} className="flex-none text-muted" />
      </button>
    );
  }
  return (
    <button
      type="button"
      title={active ? "Voir l'original" : `Traduire en ${lang}`}
      onClick={run(active ? showOriginal : translate)}
      className={MESSAGE_BUTTON}
    >
      {active ? <Undo2 size={16} className={icon} /> : <Languages size={16} className={icon} />}
      {active ? "Original" : "Traduire"}
    </button>
  );
}

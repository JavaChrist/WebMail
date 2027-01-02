"use client";

import { Pause, Play, Square, Volume2 } from "lucide-react";
import type { useReadAloud } from "@/hooks/mail/useReadAloud";

/** Boutons au-dessus du message : Résumer, Traduire, Écouter. */
export const MESSAGE_BUTTON =
  "flex min-h-[38px] items-center gap-2 rounded-[10px] border px-3.5 text-[13px] font-medium hover:bg-subtle disabled:opacity-60";

/** Écouter le message, puis mettre en pause, reprendre ou arrêter. */
export default function ReadAloudButton({
  reading: { state, play, pause, stop },
  disabled,
}: {
  reading: ReturnType<typeof useReadAloud>;
  disabled: boolean;
}) {
  const icon = "flex-none text-accent-text";
  if (state === "idle") {
    return (
      <button type="button" onClick={play} disabled={disabled} className={MESSAGE_BUTTON}>
        <Volume2 size={16} className={icon} />
        Écouter
      </button>
    );
  }
  const playing = state === "playing";
  return (
    <div role="group" aria-label="Lecture à voix haute" className="flex gap-2">
      <button type="button" onClick={playing ? pause : play} className={MESSAGE_BUTTON}>
        {playing ? <Pause size={16} className={icon} /> : <Play size={16} className={icon} />}
        {playing ? "Pause" : "Reprendre"}
      </button>
      <button type="button" onClick={stop} className={MESSAGE_BUTTON}>
        <Square size={14} className={icon} fill="currentColor" />
        Arrêter
      </button>
    </div>
  );
}

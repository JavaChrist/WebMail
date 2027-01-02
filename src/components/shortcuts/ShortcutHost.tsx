"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { useSettings } from "@/context/SettingsContext";
import { setShortcutListener, shortcutHandler, useShortcuts } from "@/hooks/useShortcuts";
import { openSettings } from "@/lib/settingsLink";
import { isPrefix, matchShortcut, pressToken } from "@/lib/shortcuts";
import ShortcutList from "./ShortcutList";

/** Temps laissé pour taper la deuxième touche de « g i ». */
const PREFIX_MS = 1500;
const MODIFIERS = ["Shift", "Control", "Alt", "AltGraph", "Meta"];

/** Zone où les lettres s'écrivent. Pas de `instanceof` : le cadre d'un message a ses propres classes. */
function isField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el?.tagName) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  return (
    el.tagName === "INPUT" &&
    !["checkbox", "radio", "button"].includes((el as HTMLInputElement).type)
  );
}

/** Le champ de recherche de la page ; il y en a un au plus d'affiché. */
function focusSearch() {
  const field = Array.from(document.querySelectorAll<HTMLInputElement>("[data-search]")).find(
    (el) => el.offsetParent !== null
  );
  field?.focus();
  field?.select();
}

/** Écoute le clavier pour toute l'application et affiche l'aide. */
export default function ShortcutHost() {
  const router = useRouter();
  const { settings, ready } = useSettings();
  const profile = ready ? settings.general.shortcuts : "none";
  const [helpOpen, setHelpOpen] = useState(false);
  const prefix = useRef({ key: "", at: 0 });

  useShortcuts({
    help: () => setHelpOpen(true),
    search: focusSearch,
    openMail: () => router.push("/email"),
    openCalendar: () => router.push("/calendar"),
    openContacts: () => router.push("/contacts"),
    openTasks: () => router.push("/tasks"),
    openHome: () => router.push("/app"),
    openSettings: () => openSettings(),
  });

  useEffect(() => {
    if (profile === "none") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || MODIFIERS.includes(e.key)) return;
      const token = pressToken(e);

      if (document.querySelector('[role="dialog"]')) {
        // Une fenêtre ouverte garde le clavier ; Ctrl Entrée l'enregistre.
        if (token === "ctrl+enter" && !e.repeat && isField(e.target)) {
          const form = (e.target as HTMLElement).closest("form");
          if (form) {
            e.preventDefault();
            form.requestSubmit();
          }
        }
        return;
      }
      // Dans un champ, seuls les raccourcis avec Ctrl et Alt restent actifs.
      if (isField(e.target) && !token.startsWith("ctrl+alt+")) return;

      const { key, at } = prefix.current;
      const before = Date.now() - at < PREFIX_MS ? key : "";
      prefix.current = { key: "", at: 0 };
      if (!before && isPrefix(token)) {
        prefix.current = { key: token, at: Date.now() };
        return;
      }
      const ids = matchShortcut(profile, token, before);
      const run = shortcutHandler(ids);
      if (!run) return;
      e.preventDefault();
      // Une touche gardée enfoncée ne fait défiler que les messages.
      if (!e.repeat || ids.includes("mailNext") || ids.includes("mailPrevious")) run();
    };
    document.addEventListener("keydown", onKeyDown);
    setShortcutListener(onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      setShortcutListener(null);
    };
  }, [profile]);

  if (!helpOpen || profile === "none") return null;
  return (
    <Modal
      title="Raccourcis clavier"
      width="sm:max-w-3xl"
      onClose={() => setHelpOpen(false)}
      dismissable
    >
      <ShortcutList profile={profile} />
    </Modal>
  );
}

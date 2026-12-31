"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/config/firebase";
import { useHasUnsavedWork } from "@/hooks/useUnsavedWork";
import { showNotice } from "@/lib/dialogs";
import { keepPush } from "@/lib/pushClient";
import {
  MESSAGES_EVENT,
  OPEN_MESSAGE_EVENT,
  SETTINGS_PARAM,
  closeSettings,
} from "@/lib/settingsLink";

/** Relie les notifications (`public/sw.js`) à la page déjà ouverte. */
export default function PushListener() {
  const router = useRouter();
  const pathname = usePathname();
  const unsaved = useHasUnsavedWork();
  const latest = useRef({ pathname, unsaved });
  useEffect(() => {
    latest.current = { pathname, unsaved };
  });

  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        if (user) keepPush(user.uid).catch((e) => console.warn("Notifications:", e));
      }),
    []
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = ({ data }: MessageEvent) => {
      if (data?.type === "new-mail") window.dispatchEvent(new Event(MESSAGES_EVENT));
      if (data?.type !== "open-message") return;
      const id = String(data.messageId ?? "");
      if (latest.current.unsaved) {
        // Ouvert derrière la saisie, le message passerait pour lu sans avoir été vu.
        showNotice(
          "Un email vous attend",
          "Terminez d'abord votre saisie, puis ouvrez-le depuis le Courrier."
        );
      } else if (latest.current.pathname === "/email") {
        if (new URLSearchParams(window.location.search).has(SETTINGS_PARAM)) closeSettings();
        if (id) window.dispatchEvent(new CustomEvent(OPEN_MESSAGE_EVENT, { detail: id }));
      } else {
        router.push(id ? `/email?emailId=${encodeURIComponent(id)}` : "/email");
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.startMessages();
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}

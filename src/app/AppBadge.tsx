"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/config/firebase";
import { countsAsUnread, setBadge } from "@/lib/badge";
import { getAccountsByUser } from "@/lib/mail/accountService";
import { getFoldersByAccount } from "@/lib/mail/folderService";
import { countMessages } from "@/lib/mail/messageService";

/** Même rythme que la relève planifiée des boîtes. */
const REFRESH_MS = 5 * 60_000;

async function countUnread(uid: string) {
  const accounts = await getAccountsByUser(uid);
  const folders = (await Promise.all(accounts.map((a) => getFoldersByAccount(a.id)))).flat();
  const counts = await Promise.all(
    folders.filter(countsAsUnread).map((f) => countMessages(f.id, true))
  );
  return counts.reduce((sum, n) => sum + n, 0);
}

/**
 * Tient à jour la pastille de l'icône tant qu'une fenêtre existe, même réduite.
 * Fenêtre fermée, `public/sw.js` s'en charge à l'arrivée d'une notification.
 */
export default function AppBadge() {
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    if (!installed || !("setAppBadge" in navigator)) return;

    const refresh = async () => {
      const uid = auth.currentUser?.uid;
      // Le courrier affiché tient déjà son propre compte (MailContext).
      if (!uid || (path.current === "/email" && !document.hidden)) return;
      try {
        const count = await countUnread(uid);
        if (auth.currentUser?.uid === uid) await setBadge(count);
      } catch (error) {
        console.warn("Pastille:", error);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) refresh();
      else setBadge(0);
    });
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}

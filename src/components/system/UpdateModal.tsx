"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@headlessui/react";
import { useTheme } from "@/context/ThemeContext";
import { useHasUnsavedWork } from "@/hooks/useUnsavedWork";
import { APP_VERSION, isNewVersion } from "@/lib/appVersion";

const CHECK_INTERVAL_MS = 60_000;

/**
 * Modale de mise à jour.
 *
 * La page embarque la version du déploiement qui l'a servie et la compare à
 * /api/version, toujours servie par le déploiement le plus récent.
 *
 * Recharger la page effacerait une saisie : tant qu'un email, un contact, un
 * rendez-vous ou un compte est en cours d'édition, la modale attend.
 */
export default function UpdateModal() {
  const { isDarkMode } = useTheme();
  const hasUnsavedWork = useHasUnsavedWork();
  const [available, setAvailable] = useState(false);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (APP_VERSION === "dev" || available) return;
    let cancelled = false;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: unknown };
        if (!cancelled && isNewVersion(APP_VERSION, version)) setAvailable(true);
      } catch {
        // Hors ligne ou serveur injoignable : nouvel essai au prochain passage.
      }
    };

    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    check();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [available]);

  if (!available || hasUnsavedWork) return null;

  return (
    // Sans bouton de fermeture : la saisie en cours est déjà protégée.
    <Dialog open onClose={() => {}} className="relative z-[300]">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel
          className={`w-full max-w-md rounded-2xl border p-6 shadow-xl ${
            isDarkMode
              ? "bg-gray-800 border-gray-700 text-white"
              : "bg-white border-gray-200 text-gray-900"
          }`}
        >
          <Dialog.Title className="text-lg font-semibold">
            Nouvelle version disponible
          </Dialog.Title>
          <Dialog.Description
            className={`mt-2 text-sm leading-6 ${
              isDarkMode ? "text-gray-300" : "text-gray-600"
            }`}
          >
            Mettez à jour pour profiter des dernières améliorations.
          </Dialog.Description>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              disabled={reloading}
              onClick={() => {
                setReloading(true);
                window.location.reload();
              }}
              className="px-4 py-2 rounded-lg text-sm text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {reloading ? "Mise à jour…" : "Mettre à jour"}
            </button>
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}

"use client";

import { Plane } from "lucide-react";
import { useMail } from "@/context/MailContext";
import { useSettings } from "@/context/SettingsContext";
import { awayState } from "@/lib/mail/away";
import { openSettings } from "@/lib/settingsLink";

/** Rappelle qu'une réponse automatique part : on l'oublie vite au retour. */
export default function AwayBanner() {
  const { accounts } = useMail();
  const { settings } = useSettings();
  const active = accounts.filter(
    (a) =>
      awayState(settings.mail.aways.find((w) => w.accountId === a.id), Date.now()) === "active"
  );
  if (!active.length) return null;
  return (
    <div className="flex flex-none items-center gap-2.5 border-b bg-accent-soft px-4 py-1 text-sm">
      <Plane size={17} className="flex-none text-accent-text" />
      <span className="min-w-0 flex-1 truncate">
        Message d&apos;absence actif : {active.map((a) => a.displayName).join(", ")}
      </span>
      <button
        type="button"
        onClick={() => openSettings("courrier")}
        className="min-h-[38px] flex-none rounded-lg px-2.5 text-[13px] font-semibold text-accent-text hover:underline"
      >
        Modifier
      </button>
    </div>
  );
}

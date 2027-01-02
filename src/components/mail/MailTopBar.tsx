"use client";

import { PanelLeft, RefreshCw, Search, X } from "lucide-react";
import { format, isToday } from "date-fns";
import { fr } from "date-fns/locale";
import { useMail, type MailViewMode } from "@/context/MailContext";

const LAYOUTS: { mode: MailViewMode; label: string }[] = [
  { mode: "right", label: "Verticale" },
  { mode: "bottom", label: "Horizontale" },
  { mode: "list", label: "Liste" },
];

export default function MailTopBar({
  onToggleSidebar,
}: {
  onToggleSidebar: () => void;
}) {
  const {
    searchTerm,
    setSearchTerm,
    closeMessage,
    syncing,
    syncAccounts,
    activeAccount,
    viewMode,
    setViewMode,
  } = useMail();

  const lastSync = activeAccount?.lastSyncAt;
  const syncLabel = syncing
    ? "Mise à jour…"
    : lastSync
    ? `À jour, ${format(lastSync, isToday(lastSync) ? "HH:mm" : "d MMM HH:mm", { locale: fr })}`
    : "Actualiser";

  return (
    <header className="flex min-h-[60px] flex-none items-center gap-1 border-b bg-surface px-2 py-2 sm:gap-2 md:px-4">
      <button
        type="button"
        onClick={onToggleSidebar}
        title="Afficher ou replier les dossiers"
        aria-label="Afficher ou replier les dossiers"
        className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle"
      >
        <PanelLeft size={20} />
      </button>

      <label className="flex min-h-[44px] min-w-0 max-w-[620px] flex-1 items-center gap-2.5 rounded-[10px] bg-subtle px-3.5 text-muted focus-within:ring-2 focus-within:ring-accent-text">
        <Search size={18} className="flex-none" />
        <input
          type="text"
          data-search
          value={searchTerm}
          onChange={(e) => {
            // Un message ouvert cacherait les résultats en disposition « Liste ».
            if (!searchTerm) closeMessage();
            setSearchTerm(e.target.value);
          }}
          aria-label="Rechercher dans tous les comptes"
          placeholder="Rechercher dans tous les comptes"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder-muted outline-none"
        />
        {searchTerm && (
          <button
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => setSearchTerm("")}
            className="flex-none hover:text-ink"
          >
            <X size={16} />
          </button>
        )}
      </label>

      <div className="hidden flex-1 lg:block" />

      <div
        role="group"
        aria-label="Disposition"
        className="hidden flex-none gap-0.5 rounded-[11px] bg-subtle p-[3px] lg:flex"
      >
        {LAYOUTS.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={viewMode === mode}
            onClick={() => setViewMode(mode)}
            className={`min-h-[36px] rounded-lg px-3 text-[13px] font-medium ${
              viewMode === mode ? "bg-surface text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={syncAccounts}
        disabled={syncing}
        title="Relever toutes les boîtes"
        aria-label={syncLabel}
        className="flex h-11 min-w-[44px] flex-none items-center justify-center gap-2 rounded-lg px-2 text-[13px] text-muted hover:bg-subtle"
      >
        <RefreshCw size={17} className={syncing ? "animate-spin" : ""} />
        <span className="hidden whitespace-nowrap xl:inline">{syncLabel}</span>
      </button>
    </header>
  );
}

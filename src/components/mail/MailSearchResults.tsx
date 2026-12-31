"use client";

import { Search, RefreshCw, Paperclip } from "lucide-react";
import { format, isToday } from "date-fns";
import { fr } from "date-fns/locale";
import { useMail } from "@/context/MailContext";
import { readStyle } from "./readStyle";
import { SEARCH_DEPTH } from "@/hooks/mail/useMailSearch";

function formatDate(date: Date): string {
  if (isToday(date)) return format(date, "HH:mm", { locale: fr });
  return format(date, "d MMM yyyy", { locale: fr });
}

export default function MailSearchResults() {
  const {
    searchResults,
    searchLoading,
    searchTerm,
    selectedMessage,
    openMessage,
    openDraft,
    accounts,
    folderMap,
  } = useMail();

  return (
    <div
      className="flex flex-col h-full bg-surface text-ink"
    >
      <div
        className="flex items-center gap-2 px-4 py-4 border-b flex-shrink-0"
      >
        <Search size={18} className="opacity-60 flex-shrink-0" />
        <div className="min-w-0">
          <h2 className="font-title font-semibold text-xl truncate leading-tight">
            Résultats de recherche
          </h2>
          <p className="text-xs text-muted truncate">
            {searchLoading
              ? "Recherche en cours…"
              : `${searchResults.length} résultat(s) pour « ${searchTerm.trim()} »`}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {searchLoading ? (
          <div className="flex items-center justify-center h-32 opacity-60">
            <RefreshCw size={20} className="animate-spin" />
          </div>
        ) : searchResults.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 opacity-50 px-6 text-center">
            <Search size={32} />
            <p className="text-sm">
              Aucun résultat parmi vos {SEARCH_DEPTH} messages les plus récents.
            </p>
          </div>
        ) : (
          <ul
            className="divide-y divide-line"
          >
            {searchResults.map((message) => {
              const isSelected = selectedMessage?.id === message.id;
              const account = accounts.find((a) => a.id === message.accountId);
              const folderName = folderMap[message.primaryFolderId]?.name;
              return (
                <li
                  key={message.id}
                  data-message={message.id}
                  onClick={() =>
                    message.isDraft ? openDraft(message) : openMessage(message)
                  }
                  className={`flex flex-col gap-1 px-4 py-[var(--row-y)] cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-accent-soft"
                      : "hover:bg-subtle"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-sm ${
                        readStyle(message.read)
                      }`}
                    >
                      {message.from.name || message.from.email || "(inconnu)"}
                    </span>
                    <span
                        className={`flex-shrink-0 text-xs ${readStyle(message.read)}`}
                      >
                      {formatDate(message.timestamp)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {message.hasAttachments && (
                      <Paperclip size={12} className="opacity-50 flex-shrink-0" />
                    )}
                    <span
                      className={`truncate text-sm ${
                        readStyle(message.read)
                      }`}
                    >
                      {message.subject || "(sans objet)"}
                    </span>
                  </div>
                  <div className="truncate text-[13px] text-muted">
                    {message.snippet}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {account && (
                      <span
                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-subtle text-muted"
                      >
                        {account.displayName}
                      </span>
                    )}
                    {folderName && (
                      <span
                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-subtle text-muted"
                      >
                        {folderName}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

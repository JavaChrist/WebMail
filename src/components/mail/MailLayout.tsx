"use client";

import { useEffect, useRef, useState } from "react";
import { PenLine } from "lucide-react";
import { useMail, type MailViewMode } from "@/context/MailContext";
import AwayBanner from "./AwayBanner";
import MailTopBar from "./MailTopBar";
import MailSidebar from "./MailSidebar";
import MailMessageList from "./MailMessageList";
import MailMessageView from "./MailMessageView";
import MailComposeModal from "./MailComposeModal";
import MailSearchResults from "./MailSearchResults";
import { useShortcuts } from "@/hooks/useShortcuts";
import Toast from "@/components/Toast";

/**
 * Classes de la liste et du message selon la disposition. Sur un écran étroit,
 * les trois se ressemblent : le message ouvert prend la place de la liste.
 */
function paneClasses(mode: MailViewMode, open: boolean): [string, string] {
  switch (mode) {
    case "right":
      return [
        `w-full flex-none lg:w-[384px] lg:border-r ${open ? "hidden lg:flex" : "flex"}`,
        `flex-1 ${open ? "flex" : "hidden lg:flex"}`,
      ];
    case "bottom":
      return [
        open ? "hidden flex-none md:flex md:h-[44%] md:border-b" : "flex flex-1",
        `flex-1 ${open ? "flex" : "hidden"}`,
      ];
    default:
      return [
        `flex-1 ${open ? "hidden" : "flex"}`,
        `flex-1 ${open ? "flex" : "hidden"}`,
      ];
  }
}

export default function MailLayout() {
  const {
    selectedMessage,
    toast,
    viewMode,
    searchActive,
    searchResults,
    listedMessages,
    openCompose,
    openMessage,
    openNeighbour,
    folders,
    selectFolder,
  } = useMail();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Le message ouvert reste visible dans la liste quand on passe au suivant.
  const listRef = useRef<HTMLDivElement>(null);
  const openId = selectedMessage?.id;
  useEffect(() => {
    if (!openId) return;
    listRef.current
      ?.querySelector(`[data-message="${CSS.escape(openId)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [openId]);

  const goTo = (type: "inbox" | "sent" | "drafts") => {
    const folder = folders.find((f) => f.folderType === type);
    if (folder) selectFolder(folder.id);
  };
  useShortcuts({
    mailNew: () => openCompose(),
    mailInbox: () => goTo("inbox"),
    mailSent: () => goTo("sent"),
    mailDrafts: () => goTo("drafts"),
    mailNext: () => {
      // Aucun message ouvert : on commence par le premier de la liste.
      const [first] = searchActive ? searchResults : listedMessages;
      if (selectedMessage) openNeighbour(1);
      else if (first && !first.isDraft) openMessage(first);
    },
    mailPrevious: () => {
      if (selectedMessage) openNeighbour(-1);
    },
  });

  const toggleSidebar = () => {
    if (window.innerWidth < 768) setMobileOpen((v) => !v);
    else setCollapsed((v) => !v);
  };

  const [listPane, messagePane] = paneClasses(viewMode, !!selectedMessage);

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {mobileOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Dossiers : colonne repliable sur ordinateur, tiroir sur téléphone */}
      <div
        className={`absolute bottom-0 left-0 top-0 z-30 h-full transition-transform md:relative ${
          mobileOpen ? "translate-x-0" : "invisible -translate-x-full md:visible"
        } md:translate-x-0`}
      >
        <MailSidebar collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <MailTopBar onToggleSidebar={toggleSidebar} />
        <AwayBanner />
        <div
          className={`flex min-h-0 flex-1 ${viewMode === "bottom" ? "flex-col" : ""}`}
        >
          <div ref={listRef} className={`min-h-0 min-w-0 flex-col ${listPane}`}>
            {searchActive ? <MailSearchResults /> : <MailMessageList />}
          </div>
          <div className={`min-h-0 min-w-0 flex-col ${messagePane}`}>
            <MailMessageView />
          </div>
        </div>
      </div>

      {!selectedMessage && (
        <button
          type="button"
          onClick={() => openCompose()}
          aria-label="Nouveau courriel"
          className="absolute bottom-4 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-white shadow-lg hover:bg-accent-strong md:hidden"
        >
          <PenLine size={22} />
        </button>
      )}

      <MailComposeModal />

      {toast && (
        <Toast
          message={toast.message}
          error={toast.type === "error"}
          className="fixed bottom-[calc(150px+env(safe-area-inset-bottom))] right-4 z-[110] md:bottom-4"
        />
      )}
    </div>
  );
}

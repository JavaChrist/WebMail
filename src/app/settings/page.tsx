"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { auth } from "@/config/firebase";
import { useSettings } from "@/context/SettingsContext";
import { getAccountsByUser } from "@/lib/mail/accountService";
import type { MailAccount } from "@/types/mail";
import AccountsSection from "@/components/settings/AccountsSection";
import AiSection from "@/components/settings/AiSection";
import CalendarSection from "@/components/settings/CalendarSection";
import ContactsSection from "@/components/settings/ContactsSection";
import GeneralSection from "@/components/settings/GeneralSection";
import MailSection from "@/components/settings/MailSection";
import SecuritySection from "@/components/settings/SecuritySection";
import SpamSection from "@/components/settings/SpamSection";
import { SECTIONS, type SectionId, type SectionProps } from "@/components/settings/sections";

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function SettingsContent() {
  const router = useRouter();
  const requested = useSearchParams().get("section");
  // Sur téléphone, sans rubrique choisie, seule la liste des rubriques s'affiche.
  const chosen = SECTIONS.find((s) => s.id === requested);
  const section = chosen ?? SECTIONS[0];

  const { saveError } = useSettings();
  const [accounts, setAccounts] = useState<MailAccount[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [search, setSearch] = useState("");
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showToast = useCallback<SectionProps["showToast"]>((message, type) => {
    clearTimeout(toastTimer.current);
    setToast({ message, error: type === "error" });
    toastTimer.current = setTimeout(() => setToast(null), type === "error" ? 6000 : 3000);
  }, []);

  const reloadAccounts = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      setAccounts(await getAccountsByUser(user.uid));
    } catch (error) {
      console.error("Erreur chargement comptes:", error);
      showToast("Les comptes n'ont pas pu être chargés", "error");
    }
  }, [showToast]);

  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        if (!user) return router.push("/login");
        setSignedIn(true);
        reloadAccounts();
      }),
    [router, reloadAccounts]
  );

  const open = (id: SectionId) => {
    setSearch("");
    router.push(`/settings?section=${id}`);
  };
  const clearEdit = useCallback(() => setEditAccountId(null), []);

  if (!signedIn) return null;

  const query = normalize(search.trim());
  const matches = SECTIONS.filter((s) => normalize(`${s.label} ${s.words}`).includes(query));
  const props: SectionProps = { accounts, reloadAccounts, showToast };

  const panels: Record<SectionId, React.ReactNode> = {
    general: <GeneralSection {...props} />,
    securite: (
      <SecuritySection
        {...props}
        onEditAccount={(id) => {
          setEditAccountId(id);
          open("comptes");
        }}
      />
    ),
    comptes: (
      <AccountsSection {...props} editAccountId={editAccountId} onEditHandled={clearEdit} />
    ),
    ia: <AiSection />,
    courrier: <MailSection {...props} />,
    spam: <SpamSection {...props} />,
    agenda: <CalendarSection />,
    contacts: <ContactsSection {...props} />,
  };

  return (
    <div className="flex h-full">
      <nav
        aria-label="Rubriques des réglages"
        className={`w-full flex-none flex-col gap-1 overflow-y-auto bg-surface px-3.5 py-5 md:flex md:w-[252px] md:border-r ${
          chosen ? "hidden" : "flex"
        }`}
      >
        <h1 className="px-2.5 pb-3 font-title text-[1.3rem] font-semibold">Réglages</h1>
        <label className="mb-3 flex min-h-[44px] flex-none items-center gap-2 rounded-[10px] bg-subtle px-3 text-muted focus-within:ring-2 focus-within:ring-accent-text">
          <Search size={17} className="flex-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Chercher un réglage"
            placeholder="Chercher un réglage"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder-muted outline-none"
          />
        </label>
        {matches.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={id === section.id ? "page" : undefined}
            onClick={() => open(id)}
            className={`flex min-h-[44px] flex-none items-center gap-3 rounded-[10px] px-3.5 text-left text-sm font-medium ${
              id === section.id
                ? "md:bg-accent-soft md:text-accent-text"
                : "hover:bg-subtle"
            }`}
          >
            <Icon size={18} className="flex-none" />
            <span className="flex-1">{label}</span>
            <ChevronRight size={17} className="flex-none text-muted md:hidden" />
          </button>
        ))}
        {!matches.length && (
          <p className="p-2.5 text-sm text-muted">Aucun réglage trouvé.</p>
        )}
      </nav>

      <div
        className={`min-w-0 flex-1 overflow-y-auto px-4 py-5 md:block md:px-8 md:py-7 ${
          chosen ? "" : "hidden"
        }`}
      >
        <div className="mx-auto flex max-w-[860px] flex-col gap-3.5">
          <h2 className="mb-1 flex items-center gap-2 font-title text-[1.75rem] font-semibold">
            <button
              type="button"
              onClick={() => router.push("/settings")}
              aria-label="Toutes les rubriques"
              className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg md:hidden"
            >
              <ArrowLeft size={22} />
            </button>
            {section.label}
          </h2>
          {saveError && (
            <p role="alert" className="rounded-[10px] bg-red-600 px-4 py-3 text-sm text-white">
              Vos choix sont gardés sur cet appareil, mais pas encore sur les autres :{" "}
              {saveError}
            </p>
          )}
          {/* Une clé par rubrique : les cartes repartent de leur état initial. */}
          <div key={section.id} className="flex flex-col gap-3.5">
            {panels[section.id]}
          </div>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-4 z-[110] rounded-lg px-4 py-2.5 text-sm text-white shadow-lg md:bottom-4 ${
            toast.error ? "bg-red-600" : "bg-rail"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  );
}

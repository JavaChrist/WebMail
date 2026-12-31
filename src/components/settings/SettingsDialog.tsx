"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { Dialog } from "@headlessui/react";
import { onAuthStateChanged } from "firebase/auth";
import { ArrowLeft, ChevronRight, Search, X } from "lucide-react";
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
import NotificationsSection from "@/components/settings/NotificationsSection";
import SecuritySection from "@/components/settings/SecuritySection";
import SpamSection from "@/components/settings/SpamSection";
import IconTile from "@/components/settings/IconTile";
import {
  ACCOUNTS_EVENT,
  SETTINGS_PARAM,
  backToSections,
  closeSettings,
  openSettings,
  switchSettings,
} from "@/lib/settingsLink";
import { SECTIONS, type SectionId, type SectionProps } from "@/components/settings/sections";
import Toast from "@/components/Toast";

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Réglages, dans une grande fenêtre au-dessus de la page en cours. */
export default function SettingsDialog() {
  const requested = useSearchParams().get(SETTINGS_PARAM);
  return requested === null ? null : <SettingsWindow requested={requested} />;
}

function SettingsWindow({ requested }: { requested: string }) {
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

  const loadAccounts = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      setAccounts(await getAccountsByUser(user.uid));
    } catch (error) {
      console.error("Erreur chargement comptes:", error);
      showToast("Les comptes n'ont pas pu être chargés", "error");
    }
  }, [showToast]);

  /** Appelé après une modification : la page dessous doit la connaître aussi. */
  const reloadAccounts = useCallback(async () => {
    await loadAccounts();
    window.dispatchEvent(new Event(ACCOUNTS_EVENT));
  }, [loadAccounts]);

  // Sans connexion, la page dessous mène elle-même à l'écran de connexion.
  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        setSignedIn(!!user);
        if (user) loadAccounts();
      }),
    [loadAccounts]
  );

  const open = (id: SectionId) => {
    setSearch("");
    // Depuis la liste du téléphone, « retour » ramène à la liste.
    if (chosen || window.matchMedia("(min-width: 768px)").matches) switchSettings(id);
    else openSettings(id);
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
    notifications: <NotificationsSection {...props} />,
    ia: <AiSection {...props} />,
    courrier: <MailSection {...props} />,
    spam: <SpamSection {...props} />,
    agenda: <CalendarSection />,
    contacts: <ContactsSection {...props} />,
  };

  return (
    <Dialog open onClose={closeSettings} className="relative z-[90]">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center md:p-6">
        <Dialog.Panel className="relative flex h-[100dvh] w-full overflow-hidden bg-canvas pt-safe text-ink md:h-[min(820px,100%)] md:max-w-[1120px] md:rounded-[18px] md:pt-0 md:shadow-2xl">
          <nav
            aria-label="Rubriques des réglages"
            className={`w-full flex-none flex-col gap-0.5 overflow-y-auto bg-surface px-3 pb-6 pt-4 md:flex md:w-[272px] md:border-r ${
              chosen ? "hidden" : "flex"
            }`}
          >
            <div className="flex flex-none items-center justify-between pb-2 pl-2.5">
              <Dialog.Title className="font-title text-[1.3rem] font-semibold">
                Réglages
              </Dialog.Title>
              <CloseButton className="md:hidden" />
            </div>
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
            {matches.map(({ id, label, icon, color, group }, i) => (
              <Fragment key={id}>
                {i > 0 && matches[i - 1].group !== group && (
                  <hr className="mx-2.5 my-2.5 flex-none border-t" />
                )}
                <button
                  type="button"
                  aria-current={id === section.id ? "page" : undefined}
                  onClick={() => open(id)}
                  className={`flex min-h-[46px] flex-none items-center gap-3 rounded-[10px] px-2.5 text-left text-sm font-medium ${
                    id === section.id
                      ? "md:bg-accent-soft md:text-accent-text"
                      : "hover:bg-subtle"
                  }`}
                >
                  <IconTile icon={icon} color={color} />
                  <span className="flex-1">{label}</span>
                  <ChevronRight size={17} className="flex-none text-muted md:hidden" />
                </button>
              </Fragment>
            ))}
            {!matches.length && (
              <p className="p-2.5 text-sm text-muted">Aucun réglage trouvé.</p>
            )}
          </nav>

          <div className={`min-w-0 flex-1 flex-col md:flex ${chosen ? "flex" : "hidden"}`}>
            <header className="flex min-h-[68px] flex-none items-center gap-2 pl-4 pr-3 md:pl-8">
              <button
                type="button"
                onClick={backToSections}
                aria-label="Toutes les rubriques"
                className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg md:hidden"
              >
                <ArrowLeft size={22} />
              </button>
              <h2 className="min-w-0 flex-1 font-title text-[1.5rem] font-semibold">
                {section.label}
              </h2>
              <CloseButton />
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 md:px-8">
              {saveError && (
                <p
                  role="alert"
                  className="mb-3.5 rounded-[10px] bg-red-600 px-4 py-3 text-sm text-white"
                >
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
        </Dialog.Panel>

        {/* Sur la page : visible aussi par-dessus une fiche ouverte. */}
        {toast &&
          createPortal(
          <Toast
            message={toast.message}
            error={toast.error}
            className="fixed right-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-[310] md:bottom-5 md:top-auto"
          />,
          document.body
        )}
      </div>
    </Dialog>
  );
}

function CloseButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={closeSettings}
      aria-label="Fermer les réglages"
      className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg hover:bg-subtle ${className}`}
    >
      <X size={21} />
    </button>
  );
}

"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { ContactRound, PanelLeft, Search, UserPlus, X } from "lucide-react";
import { auth } from "@/config/firebase";
import ContactCleanup from "@/components/contacts/ContactCleanup";
import ContactDetail from "@/components/contacts/ContactDetail";
import ContactList from "@/components/contacts/ContactList";
import ContactModal from "@/components/contacts/ContactModal";
import ContactSidebar, { viewLabel } from "@/components/contacts/ContactSidebar";
import Toast from "@/components/Toast";
import { useSettings } from "@/context/SettingsContext";
import {
  displayName,
  inView,
  matchesSearch,
  toEntries,
  type ContactSort,
  type ContactView,
} from "@/lib/contactBook";
import {
  categorizeContacts,
  deleteContacts,
  exportContacts,
  importContacts,
  listContacts,
  saveContact,
} from "@/lib/contacts";
import { askConfirm } from "@/lib/dialogs";
import { useShortcuts } from "@/hooks/useShortcuts";
import { contactCategories, type Contact, type ContactCategory } from "@/types/contact";

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

function Contacts() {
  const router = useRouter();
  const linked = useSearchParams().get("fiche");
  const { nameFormat } = useSettings().settings.contacts;
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ContactView>("people");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ContactSort>("name");
  const [descending, setDescending] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Saisie ouverte : une fiche, ou "new". */
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const opened = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const notify = useCallback((message: string, error = false) => {
    clearTimeout(toastTimer.current);
    setToast({ message, error });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const reload = useCallback(async () => {
    try {
      const list = await listContacts();
      setContacts(list);
      // Fiche demandée par un lien : montrée dans la vue qui la contient.
      const target = opened.current ? undefined : list.find((c) => c.id === linked);
      opened.current = true;
      if (target) {
        setView(inView(target, "people") ? "people" : "automatic");
        setOpenId(target.id!);
      }
    } catch (error) {
      console.error("Erreur lors du chargement des contacts:", error);
      notify("Les contacts n'ont pas pu être chargés", true);
    } finally {
      setLoading(false);
    }
  }, [notify, linked]);

  useEffect(
    () =>
      auth.onAuthStateChanged((user) => {
        if (user) reload();
        else router.push("/login");
      }),
    [router, reload]
  );

  const searching = search.trim() !== "";
  const entries = useMemo(
    () =>
      toEntries(
        contacts.filter((c) => (searching ? matchesSearch(c, search) : inView(c, view))),
        nameFormat,
        sort,
        descending
      ),
    [contacts, searching, search, view, nameFormat, sort, descending]
  );
  const openEntry = entries.find((e) => e.contacts.some((c) => c.id === openId)) ?? null;

  const show = (next: { view?: ContactView; search?: string }) => {
    setView(next.view ?? view);
    setSearch(next.search ?? "");
    setSelected(new Set());
    setOpenId(null);
    setDrawerOpen(false);
  };

  const save = async (contact: Contact): Promise<boolean> => {
    try {
      const saved = await saveContact(contact);
      setContacts((prev) =>
        contact.id ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved]
      );
      // La fiche enregistrée reste visible, même si elle change de vue.
      if (searching ? !matchesSearch(saved, search) : !inView(saved, view)) {
        setSearch("");
        setView(inView(saved, "people") ? "people" : "automatic");
        setSelected(new Set());
      }
      setOpenId(saved.id!);
      setEditing(null);
      notify(contact.id ? "Contact mis à jour" : "Contact créé");
      return true;
    } catch (error) {
      console.error("Erreur lors de la sauvegarde du contact:", error);
      notify("Le contact n'a pas pu être enregistré", true);
      return false;
    }
  };

  const remove = async (targets: Contact[]) => {
    const count = targets.length;
    const confirmed = await askConfirm({
      title:
        count > 1
          ? `Supprimer ${count} contacts ?`
          : `Supprimer « ${displayName(targets[0], nameFormat)} » ?`,
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (confirmed) await erase(targets);
  };

  const erase = async (targets: Contact[]): Promise<boolean> => {
    const count = targets.length;
    const ids = new Set(targets.map((c) => c.id!));
    try {
      await deleteContacts([...ids]);
      setContacts((prev) => prev.filter((c) => !ids.has(c.id!)));
      setSelected((prev) => new Set([...prev].filter((id) => !ids.has(id))));
      // Les autres fiches du même nom restent ouvertes.
      if (openId && ids.has(openId)) {
        setOpenId(openEntry?.contacts.find((c) => !ids.has(c.id!))?.id ?? null);
      }
      notify(count > 1 ? `${count} contacts supprimés` : "Contact supprimé");
      return true;
    } catch (error) {
      console.error("Erreur lors de la suppression des contacts:", error);
      notify("La suppression a échoué", true);
      // Une partie des lots a pu passer.
      await reload();
      return false;
    }
  };

  const cleanUp = async (targets: Contact[]) => {
    const fileName = `contacts-sauvegarde-${format(new Date(), "yyyy-MM-dd-HHmm")}.vcf`;
    exportContacts(contacts, fileName);
    const confirmed = await askConfirm({
      title: `Supprimer ${plural(targets.length, "contact")} ?`,
      message: "Sauvegarde téléchargée.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (confirmed && (await erase(targets))) setCleaning(false);
  };

  const categorize = async (targets: Contact[], categorie: ContactCategory) => {
    const ids = new Set(targets.map((c) => c.id!));
    try {
      await categorizeContacts([...ids], categorie);
      setContacts((prev) => prev.map((c) => (ids.has(c.id!) ? { ...c, categorie } : c)));
      setSelected(new Set());
      notify(
        `${plural(targets.length, "contact")} dans « ${contactCategories[categorie].label} »`
      );
    } catch (error) {
      console.error("Erreur lors du classement des contacts:", error);
      notify("Le classement a échoué", true);
      await reload();
    }
  };

  const exportList = (list: Contact[]) => {
    if (!list.length) {
      notify("Aucun contact à exporter", true);
      return;
    }
    exportContacts(list);
    notify(plural(list.length, "contact") + " dans le fichier");
  };

  const importFile = async (file: File) => {
    setDrawerOpen(false);
    try {
      const { added, skipped, birthdays } = await importContacts(file);
      await reload();
      notify(
        `${plural(added, "contact")} en plus${skipped ? `, ${skipped} déjà dans le carnet` : ""}${
          birthdays ? `, ${plural(birthdays, "anniversaire")} en plus` : ""
        }`
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "L'import a échoué", true);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copié");
    } catch {
      notify("La copie a échoué", true);
    }
  };

  const create = () => {
    setDrawerOpen(false);
    setEditing("new");
  };

  useShortcuts({ contactNew: loading ? undefined : create });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-t-2 border-accent-text" />
      </div>
    );
  }

  const selection = contacts.filter((c) => selected.has(c.id!));

  return (
    <div className="relative flex h-full w-full overflow-hidden text-ink">
      {drawerOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      {/* Vues : colonne sur ordinateur, tiroir sur téléphone. */}
      <div
        className={`absolute inset-y-0 left-0 z-30 transition-transform md:visible md:relative md:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <ContactSidebar
          contacts={contacts}
          view={searching ? null : view}
          onView={(next) => show({ view: next })}
          onCreate={create}
          onCleanup={() => {
            setDrawerOpen(false);
            setCleaning(true);
          }}
          onImport={importFile}
          onExport={() => exportList(contacts)}
        />
      </div>

      {/* Sur un écran étroit, la fiche ouverte prend la place de la liste. */}
      <div
        className={`min-w-0 flex-1 flex-col lg:w-[400px] lg:flex-none 2xl:w-[500px] lg:border-r ${
          openEntry ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="flex min-h-[60px] flex-none items-center gap-1 border-b bg-surface px-2 py-2 md:px-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Afficher les vues et les catégories"
            className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle md:hidden"
          >
            <PanelLeft size={20} />
          </button>
          <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-[10px] bg-subtle px-3.5 text-muted focus-within:ring-2 focus-within:ring-accent-text">
            <Search size={18} className="flex-none" />
            <input
              type="text"
              data-search
              value={search}
              onChange={(e) => show({ search: e.target.value })}
              aria-label="Rechercher dans tous les contacts"
              placeholder="Rechercher dans tous les contacts"
              className="min-w-0 flex-1 text-ellipsis bg-transparent text-base text-ink placeholder-muted outline-none sm:text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => show({})}
                className="flex-none hover:text-ink"
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>
        <ContactList
          // Une autre liste repart du haut.
          key={`${searching ? "search" : view}-${sort}-${descending}`}
          title={searching ? "Résultats" : viewLabel(view)}
          entries={entries}
          emptyText={
            searching
              ? "Aucun contact ne correspond à cette recherche."
              : contacts.length
                ? "Aucun contact ici pour l'instant."
                : "Votre carnet d'adresses est vide. Créez un contact ou importez un fichier .vcf."
          }
          sort={sort}
          descending={descending}
          onSort={(next, reversed) => {
            setSort(next);
            setDescending(reversed);
          }}
          openKey={openEntry?.key ?? null}
          onOpen={(key) =>
            setOpenId(entries.find((e) => e.key === key)?.contacts[0].id ?? null)
          }
          selected={selected}
          onSelect={setSelected}
          onCategorize={(category) => categorize(selection, category)}
          onExport={() => exportList(selection)}
          onDelete={() => remove(selection)}
        />
      </div>

      <div className={`min-w-0 flex-1 ${openEntry ? "flex" : "hidden lg:flex"}`}>
        {openEntry ? (
          <ContactDetail
            key={openEntry.key}
            entry={openEntry}
            onBack={() => setOpenId(null)}
            onEdit={setEditing}
            onDelete={remove}
            onCategorize={categorize}
            onCopy={copy}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-surface p-8 text-center text-sm text-muted">
            <ContactRound size={36} strokeWidth={1.5} />
            Sélectionnez un contact pour voir sa fiche
          </div>
        )}
      </div>

      {!openEntry && selected.size === 0 && (
        <button
          type="button"
          onClick={create}
          aria-label="Nouveau contact"
          className="absolute bottom-4 right-10 z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-white shadow-lg hover:bg-accent-strong md:hidden"
        >
          <UserPlus size={22} />
        </button>
      )}

      {editing && (
        <ContactModal
          contact={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {cleaning && (
        <ContactCleanup
          contacts={contacts}
          onClose={() => setCleaning(false)}
          onDelete={cleanUp}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          error={toast.error}
          className="fixed bottom-[calc(150px+env(safe-area-inset-bottom))] right-4 z-[130] md:bottom-4"
        />
      )}
    </div>
  );
}

export default function ContactsPage() {
  return (
    <Suspense>
      <Contacts />
    </Suspense>
  );
}

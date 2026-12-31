"use client";
import { useState, useEffect } from "react";
import { auth } from "@/config/firebase";
import { Search, Download, LayoutGrid, List, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  deleteContact,
  exportContacts,
  importContacts,
  listContacts,
  saveContact,
} from "@/lib/contacts";

// Import des composants et types
import ContactList from "@/components/contacts/ContactList";
import ContactModal, { Contact } from "@/components/contacts/ContactModal";

type SortField = "nom" | "prenom" | "email" | "entreprise" | "ville";
type SortOrder = "asc" | "desc";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error";
}

export default function ContactsPage() {
  const router = useRouter();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<Contact | undefined>();
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [sortField, setSortField] = useState<SortField>("nom");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.push("/login");
      } else {
        loadContacts();
      }
    });

    return () => unsubscribe();
  }, [router]);

  const showToast = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3000);
  };

  const loadContacts = async () => {
    if (!auth.currentUser) {
      setIsLoading(false);
      return;
    }

    try {
      setContacts(await listContacts());
    } catch (error) {
      console.error("Erreur lors du chargement des contacts:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Fonction de tri des contacts
  const sortContacts = (a: Contact, b: Contact) => {
    const aValue = a[sortField]?.toLowerCase() || "";
    const bValue = b[sortField]?.toLowerCase() || "";
    return sortOrder === "asc"
      ? aValue.localeCompare(bValue)
      : bValue.localeCompare(aValue);
  };

  // Filtrer les contacts selon le terme de recherche
  const filteredContacts = contacts
    .filter((contact) => {
      const searchTermLower = searchTerm.toLowerCase();
      return (
        contact.nom.toLowerCase().includes(searchTermLower) ||
        contact.prenom.toLowerCase().includes(searchTermLower) ||
        contact.email.toLowerCase().includes(searchTermLower) ||
        contact.entreprise?.toLowerCase().includes(searchTermLower) ||
        contact.ville?.toLowerCase().includes(searchTermLower)
      );
    })
    .sort(sortContacts);

  const handleSaveContact = async (contact: Contact) => {
    if (!contact.nom) {
      showToast("Le nom est obligatoire", "error");
      return;
    }
    try {
      const saved = await saveContact(contact);
      setContacts((prev) =>
        contact.id
          ? prev.map((c) => (c.id === saved.id ? saved : c))
          : [...prev, saved]
      );
      showToast(contact.id ? "Contact mis à jour" : "Contact créé");
      setIsModalOpen(false);
      setSelectedContact(undefined);
    } catch (error) {
      console.error("Erreur lors de la sauvegarde du contact:", error);
      showToast("Erreur lors de la sauvegarde du contact", "error");
    }
  };

  const handleDeleteContact = async (contact: Contact) => {
    if (!contact.id) return;
    try {
      await deleteContact(contact.id);
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      setIsModalOpen(false);
      showToast("Contact supprimé");
    } catch (error) {
      console.error("Erreur lors de la suppression du contact:", error);
      showToast("Erreur lors de la suppression du contact", "error");
    }
  };

  const handleExport = () => {
    if (!filteredContacts.length) {
      showToast("Aucun contact à exporter", "error");
      return;
    }
    exportContacts(filteredContacts);
    showToast(`${filteredContacts.length} contact(s) exporté(s)`);
  };

  const handleImport = async (file: File) => {
    try {
      const { added, skipped } = await importContacts(file);
      await loadContacts();
      showToast(
        `${added} contact(s) importé(s)${skipped ? `, ${skipped} déjà présent(s)` : ""}`
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Erreur lors de l'import",
        "error"
      );
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-accent-text"></div>
      </div>
    );
  }

  return (
    <div
      className="p-4 sm:p-8 text-ink min-h-full"
    >
      {/* En-tête */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <h1 className="font-title text-[1.75rem] font-semibold">Contacts</h1>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setViewMode(viewMode === "grid" ? "list" : "grid")}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-surface"
              title={viewMode === "grid" ? "Vue liste" : "Vue grille"}
            >
              {viewMode === "grid" ? (
                <List size={20} />
              ) : (
                <LayoutGrid size={20} />
              )}
            </button>
            <button
              onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-surface"
              title={sortOrder === "asc" ? "Tri décroissant" : "Tri croissant"}
            >
              {sortOrder === "asc" ? "↑" : "↓"}
            </button>
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className="min-h-[44px] rounded-[10px] bg-surface px-3 text-sm text-ink"
            >
              <option value="nom">Nom</option>
              <option value="prenom">Prénom</option>
              <option value="email">Email</option>
              <option value="entreprise">Entreprise</option>
              <option value="ville">Ville</option>
            </select>

            <button
              onClick={handleExport}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-surface"
              title="Exporter les contacts"
            >
              <Download size={20} />
            </button>
            {/* Bouton d'import */}
            <label
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] hover:bg-surface"
              title="Importer des contacts"
            >
              <Upload size={20} />
              <input
                type="file"
                accept=".vcf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleImport(file);
                    e.target.value = ""; // Réinitialiser l'input
                  }
                }}
              />
            </label>
            <button
              onClick={() => {
                setSelectedContact(undefined);
                setIsModalOpen(true);
              }}
              className="min-h-[44px] rounded-[10px] bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong"
            >
              <span>Nouveau contact</span>
            </button>
          </div>
        </div>

        {/* Barre de recherche */}
        <div className="relative">
          <input
            type="text"
            placeholder="Rechercher un contact"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="min-h-[44px] w-full rounded-[10px] px-4 pl-10 text-sm bg-surface text-ink placeholder-muted focus:outline-none focus:ring-2 focus:ring-accent-text"
          />
          <Search
            size={20}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted"
          />
        </div>
      </div>

      {/* Liste des contacts */}
      <ContactList
        contacts={filteredContacts}
        onContactSelect={(contact) => {
          setSelectedContact(contact);
          setIsModalOpen(true);
        }}
        viewMode={viewMode}
      />

      {/* Modal de contact */}
      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveContact}
        onDelete={handleDeleteContact}
        selectedContact={selectedContact}
      />

      {/* Toasts */}
      <div className="fixed bottom-20 right-4 z-50 space-y-2 md:bottom-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`px-4 py-2.5 rounded-lg text-sm shadow-lg ${
              toast.type === "success"
                ? "bg-rail text-white"
                : "bg-red-600 text-white"
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

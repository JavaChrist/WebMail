"use client";
import { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  doc,
  addDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/config/firebase";
import { Search, Download, LayoutGrid, List, Upload } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useRouter } from "next/navigation";
import { saveBlob } from "@/lib/download";
import { contactsToVcf, parseVcf } from "@/lib/vcard";

// Import des composants et types
import ContactList from "@/components/contacts/ContactList";
import ContactModal, {
  Contact,
  ContactCategory,
} from "@/components/contacts/ContactModal";

type SortField = "nom" | "prenom" | "email" | "entreprise" | "ville";
type SortOrder = "asc" | "desc";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error";
}

export default function ContactsPage() {
  const router = useRouter();
  const { isDarkMode } = useTheme();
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
      const contactsRef = collection(db, "contacts");
      const q = query(contactsRef, where("userId", "==", auth.currentUser.uid));
      const querySnapshot = await getDocs(q);

      const loadedContacts = querySnapshot.docs.map((doc) => {
        const data = doc.data() as Contact;
        return {
          id: doc.id,
          userId: data.userId,
          nom: data.nom || "",
          prenom: data.prenom || "",
          email: data.email || "",
          telephone: data.telephone || "",
          entreprise: data.entreprise || "",
          adresse: data.adresse || "",
          codePostal: data.codePostal || "",
          ville: data.ville || "",
          notes: data.notes || "",
          categorie: (data.categorie === "personal"
            ? "personal"
            : data.categorie || "other") as ContactCategory,
        };
      });

      setContacts(loadedContacts);
      setIsLoading(false);
    } catch (error) {
      console.error("Erreur lors du chargement des contacts:", error);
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

    if (!auth.currentUser) {
      showToast("Vous devez être connecté pour créer un contact", "error");
      return;
    }

    try {

      // Validation du champ nom uniquement
      if (!contact.nom) {
        showToast("Le nom est obligatoire", "error");
        return;
      }

      if (contact.id) {
        // Mise à jour d'un contact existant
        await updateDoc(doc(db, "contacts", contact.id), {
          ...contact,
          userId: auth.currentUser.uid,
          updatedAt: new Date(),
        });
        setContacts((prev) =>
          prev.map((c) => (c.id === contact.id ? contact : c))
        );
        showToast("Contact mis à jour avec succès", "success");
      } else {
        // Création d'un nouveau contact
        const contactData = {
          ...contact,
          userId: auth.currentUser.uid,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        const docRef = await addDoc(collection(db, "contacts"), contactData);
        setContacts((prev) => [...prev, { ...contactData, id: docRef.id }]);
        showToast("Contact créé avec succès", "success");
      }
      setIsModalOpen(false);
      setSelectedContact(undefined);
    } catch (error) {
      console.error(
        "Erreur détaillée lors de la sauvegarde du contact:",
        error
      );
      showToast(
        error instanceof Error
          ? error.message
          : "Erreur lors de la sauvegarde du contact",
        "error"
      );
    }
  };

  const handleDeleteContact = async (contact: Contact) => {
    if (!contact.id || !auth.currentUser) return;

    try {
      await deleteDoc(doc(db, "contacts", contact.id));
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      setIsModalOpen(false);
      showToast("Contact supprimé avec succès", "success");
    } catch (error) {
      console.error("Erreur lors de la suppression du contact:", error);
      showToast("Erreur lors de la suppression du contact", "error");
    }
  };

  const exportContacts = () => {
    if (filteredContacts.length === 0) {
      showToast("Aucun contact à exporter", "error");
      return;
    }
    const blob = new Blob([contactsToVcf(filteredContacts)], { type: "text/vcard" });
    saveBlob(blob, "contacts.vcf");
    showToast(`${filteredContacts.length} contact(s) exporté(s)`);
  };

  const importContacts = async (file: File) => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const parsed = parseVcf(await file.text());
      if (!parsed.length) {
        showToast("Aucun contact lisible dans ce fichier", "error");
        return;
      }
      // Réimporter le même fichier ne doit pas créer de doublons.
      const keyOf = (c: Contact) =>
        [c.nom, c.prenom, c.email].join("|").trim().toLowerCase();
      const known = new Set(contacts.map(keyOf));
      const added = parsed.filter((c) => {
        const key = keyOf(c);
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });
      const now = new Date();
      for (let i = 0; i < added.length; i += 400) {
        const batch = writeBatch(db);
        for (const contact of added.slice(i, i + 400)) {
          batch.set(doc(collection(db, "contacts")), {
            ...contact,
            userId: user.uid,
            createdAt: now,
            updatedAt: now,
          });
        }
        await batch.commit();
      }
      await loadContacts();
      const skipped = parsed.length - added.length;
      showToast(
        `${added.length} contact(s) importé(s)${skipped ? `, ${skipped} déjà présent(s)` : ""}`
      );
    } catch (error) {
      console.error("Erreur lors de l'import:", error);
      showToast("Erreur lors de l'import des contacts", "error");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div
      className={`p-4 sm:p-8 ${
        isDarkMode ? "bg-gray-950 text-white" : "bg-gray-100 text-gray-900"
      } min-h-screen`}
    >
      {/* En-tête */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <h1 className="text-2xl font-bold">Contacts</h1>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setViewMode(viewMode === "grid" ? "list" : "grid")}
              className={`p-2 rounded-lg transition-colors ${
                isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-200"
              }`}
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
              className={`p-2 rounded-lg transition-colors ${
                isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-200"
              }`}
              title={sortOrder === "asc" ? "Tri décroissant" : "Tri croissant"}
            >
              {sortOrder === "asc" ? "↑" : "↓"}
            </button>
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className={`p-2 rounded-lg ${
                isDarkMode ? "bg-gray-800 text-white" : "bg-white text-gray-900"
              }`}
            >
              <option value="nom">Nom</option>
              <option value="prenom">Prénom</option>
              <option value="email">Email</option>
              <option value="entreprise">Entreprise</option>
              <option value="ville">Ville</option>
            </select>

            <button
              onClick={exportContacts}
              className={`p-2 rounded-lg transition-colors ${
                isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-200"
              }`}
              title="Exporter les contacts"
            >
              <Download size={20} />
            </button>
            {/* Bouton d'import */}
            <label
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-200"
              }`}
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
                    importContacts(file);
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
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <span>Nouveau contact</span>
            </button>
          </div>
        </div>

        {/* Barre de recherche */}
        <div className="relative">
          <input
            type="text"
            placeholder="Rechercher un contact..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={`w-full px-4 py-2 pl-10 rounded-lg ${
              isDarkMode
                ? "bg-gray-800 text-white placeholder-gray-400"
                : "bg-white text-gray-900 placeholder-gray-500"
            } focus:outline-none focus:ring-2 focus:ring-blue-500`}
          />
          <Search
            size={20}
            className={`absolute left-3 top-1/2 transform -translate-y-1/2 ${
              isDarkMode ? "text-gray-400" : "text-gray-500"
            }`}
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
        isDarkMode={isDarkMode}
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
      <div className="fixed bottom-4 right-4 space-y-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`px-4 py-2 rounded-lg shadow-lg ${
              toast.type === "success"
                ? "bg-green-500 text-white"
                : "bg-red-500 text-white"
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

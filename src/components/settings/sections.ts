import {
  AtSign,
  Bell,
  Calendar,
  Mail,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { MailAccount } from "@/types/mail";

/** Ce que l'écran Réglages fournit à chaque rubrique. */
export interface SectionProps {
  accounts: MailAccount[];
  reloadAccounts: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error") => void;
}

/** `words` : autres mots trouvés par la recherche d'un réglage. */
export const SECTIONS = [
  { id: "general", label: "Général", icon: Settings2, color: "#4B5563", group: 1, words: "thème couleur fond image densité taille texte démarrage sombre raccourcis clavier touches barre applications ordre masquer menu profil coordonnées photo prénom nom" },
  { id: "securite", label: "Sécurité", icon: ShieldCheck, color: "#15803D", group: 1, words: "images externes pistage mot de passe session déconnexion" },
  { id: "comptes", label: "Comptes", icon: AtSign, color: "#C2410C", group: 1, words: "adresse email boîte ajouter serveur imap smtp" },
  { id: "notifications", label: "Notifications", icon: Bell, color: "#BE185D", group: 1, words: "alerte nouvel email bureau téléphone relève automatique prévenir" },
  { id: "ia", label: "Assistant IA", icon: Sparkles, color: "#7C3AED", group: 1, words: "traduction langue correction reformuler claude chatgpt connecteur mcp téléphone elevenlabs inès" },
  { id: "courrier", label: "Courrier", icon: Mail, color: "#1D64C8", group: 2, words: "disposition lecture lu suppression texte brut répondre citation pièce jointe dossiers signature modèle police taille format html annuler envoi règle filtre tri avancés copie cachée cci mailto transfert absence vacances congés réponse automatique" },
  { id: "spam", label: "Anti-spam", icon: ShieldAlert, color: "#B91C1C", group: 2, words: "indésirable bloqué sûr confiance expéditeur domaine" },
  { id: "agenda", label: "Agenda", icon: Calendar, color: "#0F766E", group: 2, words: "semaine fuseau échelle horaire vue jours travaillés" },
  { id: "contacts", label: "Contacts", icon: Users, color: "#A16207", group: 2, words: "nom adresse carte vcard import export ajout automatique" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

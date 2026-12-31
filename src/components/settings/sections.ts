import {
  AtSign,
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
  { id: "general", label: "Général", icon: Settings2, words: "thème couleur fond image densité taille texte démarrage sombre" },
  { id: "securite", label: "Sécurité", icon: ShieldCheck, words: "images externes pistage mot de passe session déconnexion" },
  { id: "comptes", label: "Comptes", icon: AtSign, words: "adresse email boîte ajouter signature serveur" },
  { id: "ia", label: "Assistant IA", icon: Sparkles, words: "traduction langue correction reformuler" },
  { id: "courrier", label: "Courrier", icon: Mail, words: "disposition lecture lu suppression texte brut répondre citation pièce jointe dossiers" },
  { id: "spam", label: "Anti-spam", icon: ShieldAlert, words: "indésirable bloqué expéditeur" },
  { id: "agenda", label: "Agenda", icon: Calendar, words: "semaine fuseau échelle horaire vue jours travaillés" },
  { id: "contacts", label: "Contacts", icon: Users, words: "nom adresse carte vcard import export ajout automatique" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

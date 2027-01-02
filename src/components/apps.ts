import { Calendar, LayoutDashboard, ListTodo, Mail, Users, type LucideIcon } from "lucide-react";
import type { AppPath } from "@/lib/apps";

/** Nom, icône et couleur de chaque application. */
export const APPS: Record<AppPath, { icon: LucideIcon; label: string; color: string }> = {
  "/email": { icon: Mail, label: "Courrier", color: "#1D64C8" },
  "/calendar": { icon: Calendar, label: "Agenda", color: "#0F766E" },
  "/tasks": { icon: ListTodo, label: "Tâches", color: "#4338CA" },
  "/contacts": { icon: Users, label: "Contacts", color: "#A16207" },
  "/app": { icon: LayoutDashboard, label: "Accueil", color: "#C2410C" },
};

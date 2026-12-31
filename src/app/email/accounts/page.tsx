import { redirect } from "next/navigation";

/** Ancienne adresse des comptes, gardée pour les favoris et raccourcis. */
export default function EmailAccountsPage() {
  redirect("/settings?section=comptes");
}

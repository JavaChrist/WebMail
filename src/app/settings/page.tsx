import { redirect } from "next/navigation";
import { SETTINGS_PARAM } from "@/lib/settingsLink";

/** Ancienne page, gardée pour les favoris : les réglages sont une fenêtre. */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { section } = await searchParams;
  const id = typeof section === "string" ? section : "";
  redirect(`/email?${SETTINGS_PARAM}=${encodeURIComponent(id)}`);
}

"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { SettingsProvider } from "@/context/SettingsContext";
import ServiceWorkerRegister from "./ServiceWorkerRegister";
import PushListener from "./PushListener";
import AppBadge from "./AppBadge";
import AppRail from "@/components/AppRail";
import SettingsDialog from "@/components/settings/SettingsDialog";
import UpdateModal from "@/components/system/UpdateModal";
import ImageBackdrop from "@/components/ImageBackdrop";
import ShortcutHost from "@/components/shortcuts/ShortcutHost";
import DialogHost from "@/components/DialogHost";

/** Pages rendues seules : redirection de départ et authentification. */
const BARE_PAGES = ["/", "/login", "/register", "/autoriser"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isBare = BARE_PAGES.includes(pathname);

  return (
    <SettingsProvider>
      <ServiceWorkerRegister />
      <PushListener />
      <AppBadge />
      {/* Pas pendant une connexion ou une inscription : la saisie serait perdue. */}
      {!isBare && <UpdateModal />}
      {isBare ? (
        children
      ) : (
        <div className="flex h-[100dvh] flex-col overflow-hidden md:flex-row">
          <AppRail />
          {/* Chaque page défile ici : la navigation reste toujours visible. */}
          <div className="relative min-h-0 min-w-0 flex-1">
            <ImageBackdrop />
            <main className="relative h-full overflow-y-auto pt-safe">{children}</main>
          </div>
          <ShortcutHost />
          <Suspense>
            <SettingsDialog />
          </Suspense>
        </div>
      )}
      <DialogHost />
    </SettingsProvider>
  );
}

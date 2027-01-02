"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Popover } from "@headlessui/react";
import { LogOut, Settings } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import type { AppPath } from "@/lib/apps";
import { signOutHere } from "@/lib/session";
import { APPS } from "./apps";
import ProfileMenu from "./profile/ProfileMenu";
import IconTile from "@/components/settings/IconTile";
import { openSettings } from "@/lib/settingsLink";

const ITEM =
  "flex flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium transition-colors";

/** Navigation entre applications : barre à gauche, ou en bas sur téléphone. */
export default function AppRail() {
  const pathname = usePathname();
  const router = useRouter();
  const { apps, hiddenApps } = useSettings().settings.general;

  const link = (href: AppPath, size: string) => {
    const { icon: Icon, label } = APPS[href];
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`${ITEM} ${size} ${
          active ? "bg-rail-active text-white" : "hover:bg-rail-active"
        }`}
      >
        <Icon size={20} strokeWidth={1.8} />
        <span>{label}</span>
      </Link>
    );
  };

  const settings = (size: string) => (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => openSettings()}
      className={`${ITEM} ${size} hover:bg-rail-active`}
    >
      <Settings size={20} strokeWidth={1.8} />
      <span>Réglages</span>
    </button>
  );
  const signOut = () => signOutHere().then(() => router.push("/login"));

  return (
    <>
      <nav
        aria-label="Applications"
        className="hidden md:flex w-[76px] flex-none flex-col items-center gap-1 overflow-y-auto bg-rail px-2 py-3.5 text-rail-text"
      >
        <Popover className="mb-3 flex-none">
          <Popover.Button
            title="Applications"
            aria-label="Applications"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white hover:ring-2 hover:ring-rail-text"
          >
            <Image src="/icone/logo96.png" alt="" width={32} height={32} priority />
          </Popover.Button>
          <Popover.Panel className="fixed left-[84px] top-3 z-50 flex w-[400px] overflow-hidden rounded-2xl border bg-surface text-ink shadow-2xl">
            {({ close }) => (
              <>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  {apps.map((href) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => close()}
                      aria-current={pathname === href ? "page" : undefined}
                      className="flex items-center gap-3.5 rounded-xl p-2 text-sm font-medium hover:bg-subtle"
                    >
                      <IconTile icon={APPS[href].icon} color={APPS[href].color} large />
                      {APPS[href].label}
                    </Link>
                  ))}
                </div>
                <div className="flex w-[170px] flex-none flex-col justify-end gap-1 bg-subtle p-3">
                  {[
                    { icon: Settings, label: "Réglages", run: () => openSettings() },
                    { icon: LogOut, label: "Se déconnecter", run: signOut },
                  ].map(({ icon: Icon, label, run }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        close();
                        run();
                      }}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium hover:bg-line"
                    >
                      <Icon size={17} className="flex-none text-muted" />
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </Popover.Panel>
        </Popover>
        {apps
          .filter((path) => !hiddenApps.includes(path))
          .map((path) => link(path, "w-[60px] min-h-[52px] flex-none"))}
        <span className="flex-1" />
        {settings("w-[60px] min-h-[52px] flex-none")}
        <button
          type="button"
          onClick={signOut}
          className={`${ITEM} !text-[10px] w-[60px] min-h-[52px] flex-none hover:bg-rail-active`}
        >
          <LogOut size={20} strokeWidth={1.8} />
          <span>Déconnexion</span>
        </button>
        <ProfileMenu onSignOut={signOut} />
      </nav>

      <nav
        aria-label="Applications"
        className="order-last flex flex-none gap-0.5 bg-rail px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] text-rail-text md:hidden"
      >
        {/* Sans menu du logo ici, toutes les applications restent à portée. */}
        {apps.map((path) => link(path, "min-h-[48px] min-w-0 flex-1"))}
        {settings("min-h-[48px] min-w-0 flex-1")}
      </nav>
    </>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Popover } from "@headlessui/react";
import {
  Calendar,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Mail,
  Settings,
  Users,
} from "lucide-react";
import { signOutHere } from "@/lib/session";
import IconTile from "@/components/settings/IconTile";
import { openSettings } from "@/lib/settingsLink";

const APPS = [
  { href: "/email", icon: Mail, label: "Courrier", color: "#1D64C8" },
  { href: "/calendar", icon: Calendar, label: "Agenda", color: "#0F766E" },
  { href: "/tasks", icon: ListTodo, label: "Tâches", color: "#4338CA" },
  { href: "/contacts", icon: Users, label: "Contacts", color: "#A16207" },
  { href: "/app", icon: LayoutDashboard, label: "Accueil", color: "#C2410C" },
];

const ITEM =
  "flex flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium transition-colors";

/** Navigation entre applications : barre à gauche, ou en bas sur téléphone. */
export default function AppRail() {
  const pathname = usePathname();
  const router = useRouter();

  const link = ({ href, icon: Icon, label }: (typeof APPS)[number], size: string) => {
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
          <Popover.Panel className="fixed left-[84px] top-3 z-50 flex w-[430px] overflow-hidden rounded-2xl border bg-surface text-ink shadow-2xl">
            {({ close }) => (
              <>
                <div className="grid flex-1 grid-cols-2 gap-1 p-4">
                  {APPS.map(({ href, icon, label, color }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => close()}
                      aria-current={pathname === href ? "page" : undefined}
                      className="flex flex-col items-center gap-2 rounded-xl py-4 text-sm font-medium hover:bg-subtle"
                    >
                      <IconTile icon={icon} color={color} large />
                      {label}
                    </Link>
                  ))}
                </div>
                <div className="flex w-[170px] flex-none flex-col gap-1 bg-subtle p-3 pt-5">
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
        {APPS.map((item) => link(item, "w-[60px] min-h-[52px] flex-none"))}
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
      </nav>

      <nav
        aria-label="Applications"
        className="order-last flex flex-none gap-0.5 bg-rail px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] text-rail-text md:hidden"
      >
        {APPS.map((item) => link(item, "min-h-[48px] min-w-0 flex-1"))}
        {settings("min-h-[48px] min-w-0 flex-1")}
      </nav>
    </>
  );
}

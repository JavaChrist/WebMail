"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Calendar,
  LayoutDashboard,
  LogOut,
  Mail,
  Settings,
  Users,
} from "lucide-react";
import { auth } from "@/config/firebase";

const APPS = [
  { href: "/email", icon: Mail, label: "Courrier" },
  { href: "/calendar", icon: Calendar, label: "Agenda" },
  { href: "/contacts", icon: Users, label: "Contacts" },
  { href: "/app", icon: LayoutDashboard, label: "Accueil" },
];
const SETTINGS = { href: "/settings", icon: Settings, label: "Réglages" };

const ITEM =
  "flex flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium transition-colors";

/** Navigation entre applications : barre à gauche, ou en bas sur téléphone. */
export default function AppRail() {
  const pathname = usePathname();
  const router = useRouter();

  const link = ({ href, icon: Icon, label }: typeof SETTINGS, size: string) => {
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

  return (
    <>
      <nav
        aria-label="Applications"
        className="hidden md:flex w-[76px] flex-none flex-col items-center gap-1 overflow-y-auto bg-rail px-2 py-3.5 text-rail-text"
      >
        <span className="mb-3 flex h-10 w-10 flex-none items-center justify-center rounded-[10px] bg-white">
          <Image src="/icone/logo96.png" alt="WebMail" width={32} height={32} priority />
        </span>
        {APPS.map((item) => link(item, "w-[60px] min-h-[52px] flex-none"))}
        <span className="flex-1" />
        {link(SETTINGS, "w-[60px] min-h-[52px] flex-none")}
        <button
          type="button"
          onClick={() => auth.signOut().then(() => router.push("/login"))}
          className={`${ITEM} !text-[10px] w-[60px] min-h-[52px] flex-none hover:bg-rail-active`}
        >
          <LogOut size={20} strokeWidth={1.8} />
          <span>Déconnexion</span>
        </button>
      </nav>

      <nav
        aria-label="Applications"
        className="order-last flex flex-none gap-1 bg-rail px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] text-rail-text md:hidden"
      >
        {[...APPS, SETTINGS].map((item) => link(item, "min-h-[48px] flex-1"))}
      </nav>
    </>
  );
}

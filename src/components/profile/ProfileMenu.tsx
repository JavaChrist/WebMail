"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Popover } from "@headlessui/react";
import { LogOut, ShieldCheck, UserRoundPen } from "lucide-react";
import { auth } from "@/config/firebase";
import { useSettings } from "@/context/SettingsContext";
import { fullName } from "@/lib/profile";
import { openSettings } from "@/lib/settingsLink";
import Avatar from "./Avatar";
import ProfileModal from "./ProfileModal";

/** Photo en bas de la barre : coordonnées, sécurité et déconnexion. */
export default function ProfileMenu({ onSignOut }: { onSignOut: () => void }) {
  const { profile } = useSettings().settings;
  const [email, setEmail] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (user) => setEmail(user?.email ?? "")), []);

  const name = fullName(profile);
  const items = [
    { icon: UserRoundPen, label: "Modifier mes coordonnées", run: () => setEditing(true) },
    { icon: ShieldCheck, label: "Connexion et sécurité", run: () => openSettings("securite") },
    { icon: LogOut, label: "Se déconnecter", run: onSignOut },
  ];

  return (
    <>
      <Popover className="mt-1 flex-none">
        <Popover.Button
          title="Mon profil"
          aria-label="Mon profil"
          className="flex rounded-full hover:ring-2 hover:ring-rail-text"
        >
          <Avatar size={40} />
        </Popover.Button>
        <Popover.Panel className="fixed bottom-3 left-[84px] z-50 w-[300px] overflow-hidden rounded-2xl border bg-surface text-ink shadow-2xl">
          {({ close }) => (
            <>
              <div className="flex items-center gap-3.5 border-b p-4">
                <Avatar size={56} />
                <div className="min-w-0">
                  {name && <div className="truncate font-title text-lg font-semibold">{name}</div>}
                  <div className="truncate text-[13px] text-muted">{email}</div>
                </div>
              </div>
              <div className="flex flex-col p-2">
                {items.map(({ icon: Icon, label, run }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      close();
                      run();
                    }}
                    className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-subtle"
                  >
                    <Icon size={18} className="flex-none text-muted" />
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </Popover.Panel>
      </Popover>
      {editing && <ProfileModal email={email} onClose={() => setEditing(false)} />}
    </>
  );
}

"use client";

import { UserRound } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { initials } from "@/lib/profile";

/** Photo de l'utilisateur, sinon ses initiales. `photo` : une photo pas encore enregistrée. */
export default function Avatar({ size, photo }: { size: number; photo?: string }) {
  const { profile } = useSettings().settings;
  const src = photo ?? profile.photo;
  const letters = initials(profile);
  return (
    <span
      aria-hidden="true"
      className="flex flex-none items-center justify-center overflow-hidden rounded-full bg-accent font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {src ? (
        // Image déjà réduite et contenue dans la page : rien à optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        letters || <UserRound size={size * 0.55} strokeWidth={1.8} />
      )}
    </span>
  );
}

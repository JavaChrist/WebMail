"use client";

import { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import Modal from "@/components/Modal";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { preparePhoto } from "@/lib/backgroundImage";
import { PROFILE_LIMITS, type ProfileText } from "@/lib/profile";
import Avatar from "./Avatar";

const INPUT =
  "min-h-[44px] w-full rounded-[9px] border bg-surface px-3 text-base font-normal text-ink disabled:bg-subtle disabled:text-muted sm:text-sm";
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold";

/** Coordonnées et photo de l'utilisateur. Monté seulement quand il est ouvert. */
export default function ProfileModal({ email, onClose }: { email: string; onClose: () => void }) {
  const { settings, update } = useSettings();
  const [profile, setProfile] = useState(settings.profile);
  const [error, setError] = useState("");
  useUnsavedWork(true);

  const field = (
    name: ProfileText,
    label: string,
    wrap: string,
    props: React.ComponentPropsWithoutRef<"input"> = {}
  ) => (
    <label className={`${LABEL} ${wrap}`}>
      {label}
      <input
        type="text"
        {...props}
        maxLength={PROFILE_LIMITS[name]}
        value={profile[name]}
        onChange={(e) => setProfile({ ...profile, [name]: e.target.value })}
        className={INPUT}
      />
    </label>
  );

  const choosePhoto = async (file: File) => {
    try {
      const photo = await preparePhoto(file);
      setProfile((p) => ({ ...p, photo }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cette image n'est pas lisible");
    }
  };

  return (
    <Modal
      title="Mes coordonnées"
      width="sm:max-w-xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="submit" form="profile-form" className={PRIMARY_BUTTON}>
            Enregistrer
          </button>
        </>
      }
    >
      <form
        id="profile-form"
        onSubmit={(e) => {
          e.preventDefault();
          update("profile", profile);
          onClose();
        }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-6"
      >
        <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
          <Avatar size={72} photo={profile.photo} />
          <label className={`${SECONDARY_BUTTON} self-center`}>
            <ImagePlus size={17} />
            {profile.photo ? "Changer la photo" : "Ajouter une photo"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) choosePhoto(file);
              }}
            />
          </label>
          {profile.photo && (
            <button
              type="button"
              title="Retirer la photo"
              aria-label="Retirer la photo"
              onClick={() => setProfile({ ...profile, photo: "" })}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
            >
              <Trash2 size={18} />
            </button>
          )}
          {error && (
            <p role="alert" className="w-full text-sm text-red-500">
              {error}
            </p>
          )}
        </div>
        {field("firstName", "Prénom", "sm:col-span-3", { autoComplete: "given-name" })}
        {field("lastName", "Nom", "sm:col-span-3", { autoComplete: "family-name" })}
        {field("company", "Société", "sm:col-span-3", { autoComplete: "organization" })}
        {field("role", "Fonction", "sm:col-span-3", { autoComplete: "organization-title" })}
        <label className={`${LABEL} sm:col-span-3`}>
          Adresse de connexion
          <input type="email" value={email} disabled className={INPUT} />
        </label>
        {field("phone", "Téléphone", "sm:col-span-3", { type: "tel", autoComplete: "tel" })}
        {field("address", "Adresse", "sm:col-span-6", { autoComplete: "street-address" })}
        {field("zip", "Code postal", "sm:col-span-2", { autoComplete: "postal-code" })}
        {field("city", "Ville", "sm:col-span-4", { autoComplete: "address-level2" })}
        <label className={`${LABEL} sm:col-span-6`}>
          Note
          <textarea
            value={profile.note}
            maxLength={PROFILE_LIMITS.note}
            onChange={(e) => setProfile({ ...profile, note: e.target.value })}
            rows={3}
            className={`${INPUT} py-2.5`}
          />
        </label>
      </form>
    </Modal>
  );
}

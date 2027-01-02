"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { APPS } from "@/components/apps";
import { useSettings } from "@/context/SettingsContext";
import { prepareBackground } from "@/lib/backgroundImage";
import { ACCENTS, type Accent } from "@/lib/settings";
import { BACKGROUND_CHOICES } from "@/lib/theme";
import { SHORTCUT_PROFILES, type ShortcutProfile } from "@/lib/shortcuts";
import ShortcutList from "@/components/shortcuts/ShortcutList";
import Avatar from "@/components/profile/Avatar";
import ProfileModal from "@/components/profile/ProfileModal";
import { auth } from "@/config/firebase";
import { fullName } from "@/lib/profile";
import AppsCard from "./AppsCard";
import type { SectionProps } from "./sections";
import { Card, Group, Radios, SECONDARY_BUTTON, Select } from "./ui";

export default function GeneralSection({ showToast }: SectionProps) {
  const { settings, update, image, setImage } = useSettings();
  const { accent, background, imageFit, density, textSize, startPage, apps, shortcuts } =
    settings.general;
  const [editingProfile, setEditingProfile] = useState(false);
  const email = auth.currentUser?.email ?? "";

  const backgrounds = image
    ? [
        ...BACKGROUND_CHOICES,
        {
          id: "image" as const,
          label: "Votre image",
          preview: `url("${image.url}") center / cover`,
        },
      ]
    : BACKGROUND_CHOICES;

  const importImage = async (file: File) => {
    try {
      setImage(await prepareBackground(file));
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Import impossible", "error");
    }
  };

  return (
    <>
      <div className="flex min-h-[72px] items-center gap-3.5 rounded-[14px] bg-surface px-5 py-3.5">
        <Avatar size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold">
            {fullName(settings.profile) || "Mes coordonnées"}
          </h2>
          <p className="truncate text-[13px] text-muted">{email}</p>
        </div>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditingProfile(true)}>
          Modifier
        </button>
      </div>
      {editingProfile && <ProfileModal email={email} onClose={() => setEditingProfile(false)} />}

      <Card title="Thème" description="Couleurs, fond et densité de l'affichage" open>
        <Group title="Couleur principale">
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(ACCENTS) as Accent[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-label={id}
                title={id}
                aria-pressed={id === accent}
                onClick={() => update("general", { accent: id })}
                className="h-11 w-11 rounded-full border-[3px] border-surface"
                style={{
                  backgroundColor: ACCENTS[id],
                  boxShadow: `0 0 0 2px ${id === accent ? ACCENTS[id] : "transparent"}`,
                }}
              />
            ))}
          </div>
        </Group>

        <Group title="Fond">
          <div className="flex flex-wrap gap-3.5">
            {backgrounds.map(({ id, label, preview }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === background}
                onClick={() => update("general", { background: id })}
                className="flex w-[100px] flex-col gap-2 rounded-[11px] text-[13px] sm:w-[122px]"
              >
                <span
                  className={`h-16 w-full rounded-[11px] border sm:h-[78px] ${
                    id === background ? "ring-[3px] ring-accent-text" : ""
                  }`}
                  style={{ background: preview }}
                />
                <span className="w-full text-center">{label}</span>
              </button>
            ))}
          </div>
          {image && background === "image" && (
            <div className="flex">
              <Select
                label="Affichage de l'image"
                value={imageFit}
                choices={[
                  { value: "contain", label: "Image entière" },
                  { value: "cover", label: "Remplir l'écran" },
                ]}
                onChange={(value) => update("general", { imageFit: value })}
              />
            </div>
          )}
          <label className={SECONDARY_BUTTON}>
            <ImagePlus size={17} />
            {image ? "Changer l'image" : "Importer une image"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) importImage(file);
              }}
            />
          </label>
          <p className="text-[13px] text-muted">
            L&apos;image reste sur cet appareil.
          </p>
        </Group>

        <div className="flex flex-wrap gap-4">
          <Select
            label="Espacement des listes"
            value={density}
            choices={[
              { value: "comfortable", label: "Confortable" },
              { value: "compact", label: "Compact" },
            ]}
            onChange={(value) => update("general", { density: value })}
          />
          <Select
            label="Taille du texte"
            value={textSize}
            choices={[
              { value: "normal", label: "Normale" },
              { value: "large", label: "Grande" },
              { value: "xlarge", label: "Très grande" },
            ]}
            onChange={(value) => update("general", { textSize: value })}
          />
        </div>
      </Card>

      <Card title="Démarrage" description="Écran affiché à l'ouverture de WebMail">
        <Select
          label="Ouvrir WebMail sur"
          value={startPage}
          choices={apps.map((value) => ({ value, label: APPS[value].label }))}
          onChange={(value) => update("general", { startPage: value })}
        />
      </Card>

      <AppsCard />

      <Card title="Raccourcis clavier" description="Touches pour aller plus vite sur ordinateur">
        <Radios
          title="Touches identiques à celles de"
          value={shortcuts}
          choices={(Object.keys(SHORTCUT_PROFILES) as ShortcutProfile[]).map((value) => ({
            value,
            label: SHORTCUT_PROFILES[value],
          }))}
          onChange={(value) => update("general", { shortcuts: value })}
        />
        {shortcuts !== "none" && <ShortcutList profile={shortcuts} />}
      </Card>
    </>
  );
}

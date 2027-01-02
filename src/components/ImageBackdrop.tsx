"use client";

import { useSettings } from "@/context/SettingsContext";

/** Image de fond importée, derrière la page et à côté de la navigation. */
export default function ImageBackdrop() {
  const { settings, image } = useSettings();
  const { background, imageFit } = settings.general;
  if (background !== "image" || !image) return null;
  const backgroundImage = `url("${image.url}")`;
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      {imageFit === "contain" && (
        // Les bords laissés libres par l'image entière reprennent ses couleurs.
        <div
          className="absolute -inset-16 bg-cover bg-center blur-2xl"
          style={{ backgroundImage }}
        />
      )}
      <div
        className={`absolute inset-0 bg-center bg-no-repeat ${
          imageFit === "contain" ? "bg-contain" : "bg-cover"
        }`}
        style={{ backgroundImage }}
      />
    </div>
  );
}

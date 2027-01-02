import { ACCENTS, type Background, type Settings } from "./settings";

/** Image de fond importée : gardée sur l'appareil, trop lourde à synchroniser. */
export interface CustomImage {
  url: string;
  /** Image sombre : seuls les textes posés directement dessus passent en blanc. */
  dark: boolean;
}

interface Palette {
  bg: string;
  surface: string;
  subtle: string;
  text: string;
  muted: string;
  line: string;
}

const PALETTES: Record<"blanc" | "gris" | "solarise" | "sombre", Palette> = {
  blanc: { bg: "#FFFFFF", surface: "#FFFFFF", subtle: "#F3F4F6", text: "#17191C", muted: "#5A616B", line: "#E2E5E9" },
  gris: { bg: "#E9EBEE", surface: "#FFFFFF", subtle: "#F3F4F6", text: "#17191C", muted: "#5A616B", line: "#E2E5E9" },
  solarise: { bg: "#E9E1CC", surface: "#FBF6E9", subtle: "#F1EAD8", text: "#2B2A24", muted: "#645F50", line: "#DDD4BD" },
  sombre: { bg: "#0F1113", surface: "#181B1F", subtle: "#23272D", text: "#ECEEF0", muted: "#A6AEB8", line: "#2E343B" },
};

const GRADIENTS: Partial<Record<Background, string>> = {
  brume: "linear-gradient(160deg, #C9D6DF, #EEF1F3)",
  aube: "linear-gradient(160deg, #F3C9A5, #F6E9DC)",
  foret: "linear-gradient(160deg, #9DB8A4, #E3EBE2)",
  nuit: "linear-gradient(160deg, #1B2333, #3A2C3F)",
};

export const BACKGROUND_CHOICES: { id: Background; label: string; preview: string }[] = [
  { id: "blanc", label: "Blanc", preview: PALETTES.blanc.bg },
  { id: "gris", label: "Gris fumé", preview: PALETTES.gris.bg },
  { id: "solarise", label: "Solarisé", preview: PALETTES.solarise.bg },
  { id: "sombre", label: "Sombre", preview: PALETTES.sombre.bg },
  { id: "brume", label: "Brume", preview: GRADIENTS.brume! },
  { id: "aube", label: "Aube", preview: GRADIENTS.aube! },
  { id: "foret", label: "Forêt", preview: GRADIENTS.foret! },
  { id: "nuit", label: "Nuit", preview: GRADIENTS.nuit! },
];

const TEXT_SIZES = { normal: "100%", large: "112.5%", xlarge: "125%" };

export interface Theme {
  dark: boolean;
  vars: Record<string, string>;
}

export function buildTheme(
  { accent, background, density, textSize }: Settings["general"],
  image: CustomImage | null
): Theme {
  const custom = background === "image" ? image : null;
  const dark = background === "sombre" || background === "nuit";
  const base = dark
    ? PALETTES.sombre
    : background === "blanc" || background === "solarise"
    ? PALETTES[background]
    : PALETTES.gris;
  const color = ACCENTS[accent];
  const lightOnImage = !!custom?.dark;
  return {
    dark,
    vars: {
      "--a": color,
      "--ah": `color-mix(in srgb, ${color} 85%, black)`,
      "--at": dark ? `color-mix(in srgb, ${color} 45%, white)` : color,
      "--as": `color-mix(in srgb, ${color} ${dark ? 28 : 9}%, ${base.surface})`,
      "--bg": base.bg,
      "--s": base.surface,
      "--s2": base.subtle,
      "--t": base.text,
      "--m": base.muted,
      "--l": base.line,
      "--on-bg": lightOnImage ? "#FFFFFF" : base.text,
      // Détache les titres de la photo, quelle qu'elle soit.
      "--on-bg-shadow": custom
        ? lightOnImage
          ? "0 1px 3px rgb(0 0 0 / 0.75)"
          : "0 0 6px rgb(255 255 255 / 0.9)"
        : "none",
      "--bg-image": custom ? `url("${custom.url}")` : GRADIENTS[background] ?? "none",
      "--row-y": density === "compact" ? "0.4rem" : "0.8rem",
      "font-size": TEXT_SIZES[textSize],
      "color-scheme": dark ? "dark" : "light",
    },
  };
}

/** Copie du thème relue avant le premier affichage (cf. THEME_SCRIPT). */
export const THEME_KEY = "webmail.theme";

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme.dark);
  for (const [name, value] of Object.entries(theme.vars)) {
    root.style.setProperty(name, value);
  }
  try {
    // L'image de fond n'est pas recopiée : elle pèse trop pour être stockée deux fois.
    const vars = theme.vars["--bg-image"].includes("url(")
      ? { ...theme.vars, "--bg-image": "none" }
      : theme.vars;
    localStorage.setItem(THEME_KEY, JSON.stringify({ dark: theme.dark, vars }));
  } catch {
    /* stockage indisponible : le thème reste appliqué pour cette visite */
  }
}

/** Pose le dernier thème avant l'affichage, pour éviter un éclair blanc. */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("${THEME_KEY}")),r=document.documentElement;if(t){r.classList.toggle("dark",!!t.dark);for(var k in t.vars)r.style.setProperty(k,t.vars[k])}}catch(e){}`;

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/config/firebase";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type Settings,
  type SettingsPatch,
  type SettingsSection,
} from "@/lib/settings";
import { toObjectUrl } from "@/lib/backgroundImage";
import { applyTheme, buildTheme, type CustomImage } from "@/lib/theme";

const SETTINGS_KEY = "webmail.settings";
const IMAGE_KEY = "webmail.background";
const SAVE_DELAY_MS = 600;

interface SettingsContextValue {
  settings: Settings;
  /** Faux tant que les réglages gardés sur l'appareil n'ont pas été relus. */
  ready: boolean;
  /** Dernier enregistrement refusé : les choix restent sur cet appareil. */
  saveError: string | null;
  update: <S extends SettingsSection>(
    section: S,
    values: Partial<Settings[S]>
  ) => void;
  dark: boolean;
  image: CustomImage | null;
  setImage: (image: CustomImage) => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

interface Stored {
  uid: string | null;
  settings: Settings;
}

/** Image gardée sur l'appareil, avec une adresse utilisable comme fond. */
function readImage(): CustomImage | null {
  const stored = read<CustomImage>(IMAGE_KEY);
  try {
    return stored && { ...stored, url: toObjectUrl(stored.url) };
  } catch {
    return null;
  }
}

/** Réglages de l'appareil, ou reprise de ceux d'avant l'écran Réglages. */
function readStored(): Stored {
  const stored = read<Stored>(SETTINGS_KEY);
  if (stored) {
    return { uid: stored.uid, settings: mergeSettings(DEFAULT_SETTINGS, stored.settings) };
  }
  let theme: string | null = null;
  let layout: string | null = null;
  try {
    theme = localStorage.getItem("theme");
    layout = localStorage.getItem("mail.viewMode");
  } catch {
    /* stockage indisponible */
  }
  const dark = theme
    ? theme === "dark"
    : window.matchMedia("(prefers-color-scheme: dark)").matches;
  return {
    uid: null,
    settings: mergeSettings(DEFAULT_SETTINGS, {
      general: { background: dark ? "sombre" : "gris" },
      mail: { layout },
    }),
  };
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [image, setImageState] = useState<CustomImage | null>(null);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const uidRef = useRef<string | null>(null);
  /** Changements pas encore enregistrés sur le serveur. */
  const pendingRef = useRef<SettingsPatch>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timerRef.current);
    const patch = pendingRef.current;
    if (!uidRef.current || !Object.keys(patch).length) return;
    pendingRef.current = {};
    try {
      await apiJson("/api/settings", patch);
      setSaveError(null);
    } catch (error) {
      // Gardé pour le prochain essai, sans écraser un choix fait entre-temps.
      const newer = pendingRef.current;
      pendingRef.current = Object.fromEntries(
        Object.keys({ ...patch, ...newer }).map((s) => {
          const key = s as SettingsSection;
          return [key, { ...patch[key], ...newer[key] }];
        })
      );
      setSaveError(error instanceof Error ? error.message : "Erreur inconnue");
    }
  }, []);

  useEffect(() => {
    const stored = readStored();
    uidRef.current = stored.uid;
    setSettings(stored.settings);
    setImageState(readImage());
    setReady(true);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      // Un autre utilisateur du même navigateur ne reprend pas ces réglages.
      if (uidRef.current && uidRef.current !== user.uid) {
        pendingRef.current = {};
        setSettings(DEFAULT_SETTINGS);
      }
      uidRef.current = user.uid;
      try {
        const res = await apiFetch("/api/settings");
        const { settings: saved } = (await res.json()) as { settings: unknown };
        if (uidRef.current !== user.uid) return;
        setSettings((current) =>
          mergeSettings(saved ? mergeSettings(DEFAULT_SETTINGS, saved) : current, pendingRef.current)
        );
      } catch (error) {
        console.error("Réglages non relus, ceux de l'appareil sont gardés:", error);
      }
      flush();
    });
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onHide);
      clearTimeout(timerRef.current);
    };
  }, [flush]);

  const theme = useMemo(
    () => buildTheme(settings.general, image),
    [settings.general, image]
  );
  useEffect(() => {
    if (ready) applyTheme(theme);
  }, [ready, theme]);
  useEffect(() => {
    if (ready) write(SETTINGS_KEY, { uid: uidRef.current, settings });
  }, [ready, settings]);

  const update = useCallback<SettingsContextValue["update"]>(
    (section, values) => {
      const patch = { [section]: values } as SettingsPatch;
      setSettings((current) => mergeSettings(current, patch));
      pendingRef.current = {
        ...pendingRef.current,
        [section]: { ...pendingRef.current[section], ...values },
      };
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush]
  );

  const setImage = useCallback(
    (value: CustomImage) => {
      if (!write(IMAGE_KEY, value)) throw new Error("Image trop lourde pour cet appareil");
      setImageState({ ...value, url: toObjectUrl(value.url) });
      update("general", { background: "image" });
    },
    [update]
  );

  return (
    <SettingsContext.Provider
      value={{ settings, ready, saveError, update, dark: theme.dark, image, setImage }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("useSettings doit être utilisé dans SettingsProvider");
  return context;
}

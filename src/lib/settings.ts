/** Réglages de l'application : valeurs permises, valeurs par défaut, contrôle. */
import { APP_PATHS, readAppOrder, readHiddenApps } from "./apps";
import { boundedText, PROFILE_LIMITS, readPhoto } from "./profile";
import { homeBlock, readHomeBlocks } from "./homeBlocks";
import { SHORTCUT_PROFILES, type ShortcutProfile } from "./shortcuts";
import { readAways } from "./mail/away";
import { readRules } from "./mail/rules";
import { SPEECH_LANGUAGES, type SpeechLang } from "./mail/speech";
import { isValidEmail } from "./mail/text";

export const ACCENTS = {
  orange: "#C2410C",
  rouge: "#C81E1E",
  ambre: "#A14F06",
  vert: "#15803D",
  sarcelle: "#0F766E",
  bleu: "#1D64C8",
  indigo: "#4338CA",
  violet: "#6D28D9",
  magenta: "#A21CAF",
  rose: "#BE185D",
  pierre: "#57534E",
  ardoise: "#475569",
} as const;
export type Accent = keyof typeof ACCENTS;

const BACKGROUNDS = [
  "blanc", "gris", "solarise", "sombre",
  "brume", "aube", "foret", "nuit",
  "image",
] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** Règle d'un champ : renvoie la valeur si elle est permise, sinon `undefined`. */
type Rule<T> = (value: unknown) => T | undefined;

const oneOf =
  <T extends string | number>(values: readonly T[]): Rule<T> =>
  (value) => values.find((v) => v === value);
const flag: Rule<boolean> = (value) =>
  typeof value === "boolean" ? value : undefined;
const texts =
  (max: number): Rule<string[]> =>
  (value) =>
    Array.isArray(value)
      ? Array.from(
          new Set(
            value.filter(
              (v): v is string => typeof v === "string" && !!v && v.length <= 320
            )
          )
        ).slice(-max)
      : undefined;
const days: Rule<number[]> = (value) =>
  Array.isArray(value)
    ? [0, 1, 2, 3, 4, 5, 6].filter((d) => value.includes(d))
    : undefined;

const hexColor: Rule<string> = (value) =>
  typeof value === "string" && /^(#[0-9a-f]{6})?$/i.test(value) ? value : undefined;

const optionalEmail: Rule<string> = (value) =>
  value === "" || (typeof value === "string" && isValidEmail(value)) ? value : undefined;

/** Polices présentes sur presque tous les appareils ; "" laisse celle du destinataire. */
export const FONTS = [
  "", "Arial", "Verdana", "Tahoma", "Trebuchet MS", "Georgia", "Times New Roman",
  "Courier New",
] as const;
/** Tailles en pixels ; 0 laisse celle du destinataire. */
export const FONT_SIZES = [0, 12, 13, 14, 15, 16, 18, 20, 24, 32] as const;

const hours = Array.from({ length: 25 }, (_, i) => i);

const RULES = {
  profile: {
    firstName: boundedText(PROFILE_LIMITS.firstName),
    lastName: boundedText(PROFILE_LIMITS.lastName),
    company: boundedText(PROFILE_LIMITS.company),
    role: boundedText(PROFILE_LIMITS.role),
    phone: boundedText(PROFILE_LIMITS.phone),
    address: boundedText(PROFILE_LIMITS.address),
    zip: boundedText(PROFILE_LIMITS.zip),
    city: boundedText(PROFILE_LIMITS.city),
    note: boundedText(PROFILE_LIMITS.note),
    photo: readPhoto,
  },
  general: {
    accent: oneOf(Object.keys(ACCENTS) as Accent[]),
    background: oneOf(BACKGROUNDS),
    imageFit: oneOf(["contain", "cover"] as const),
    density: oneOf(["comfortable", "compact"] as const),
    textSize: oneOf(["normal", "large", "xlarge"] as const),
    startPage: oneOf(APP_PATHS),
    apps: readAppOrder,
    hiddenApps: readHiddenApps,
    homeBlocks: readHomeBlocks,
    shortcuts: oneOf(Object.keys(SHORTCUT_PROFILES) as ShortcutProfile[]),
  },
  mail: {
    layout: oneOf(["right", "bottom", "list"] as const),
    markRead: oneOf(["open", "delay", "never"] as const),
    afterDelete: oneOf(["list", "next"] as const),
    plainText: flag,
    remoteImages: oneOf(["ask", "allowed", "always"] as const),
    imageSenders: texts(500),
    quoteOriginal: flag,
    attachmentReminder: flag,
    hiddenFolders: texts(500),
    format: oneOf(["both", "html", "text"] as const),
    fontFamily: oneOf(FONTS),
    fontSize: oneOf(FONT_SIZES),
    fontColor: hexColor,
    sendDelay: oneOf([0, 5, 10, 60] as const),
    rules: readRules,
    aways: readAways,
    safeSenders: texts(500),
    alwaysBcc: optionalEmail,
    deleteForever: flag,
    forwardMode: oneOf(["inline", "attachment"] as const),
  },
  ai: {
    enabled: flag,
    targetLang: oneOf([
      "français", "anglais", "espagnol", "allemand", "italien", "portugais",
    ] as const),
    summaryAuto: flag,
    summaryInList: flag,
    summaryLength: oneOf(["short", "standard", "detailed"] as const),
    summaryExcluded: texts(500),
    voiceRate: oneOf([0.8, 1, 1.2, 1.5] as const),
    dictationLang: oneOf(SPEECH_LANGUAGES.map((l): SpeechLang => l.value)),
  },
  calendar: {
    step: oneOf([15, 30, 60] as const),
    view: oneOf(["week", "day", "month", "agenda"] as const),
    weekStart: oneOf([1, 0] as const),
    dayStart: oneOf(hours),
    dayEnd: oneOf(hours),
    workDays: days,
    secondZone: oneOf([
      "", "Europe/London", "America/New_York", "America/Los_Angeles",
      "America/Montreal", "Asia/Dubai", "Asia/Tokyo",
    ] as const),
  },
  contacts: {
    nameFormat: oneOf(["first", "last", "lastComma"] as const),
    maps: oneOf(["google", "osm", "none"] as const),
    autoAdd: flag,
  },
} satisfies Record<string, Record<string, Rule<unknown>>>;

type Rules = typeof RULES;
export type SettingsSection = keyof Rules;
export type Settings = {
  [S in SettingsSection]: {
    [K in keyof Rules[S]]: Rules[S][K] extends Rule<infer T> ? T : never;
  };
};
export type SettingsPatch = { [S in SettingsSection]?: Partial<Settings[S]> };

export const DEFAULT_SETTINGS: Settings = {
  profile: {
    firstName: "",
    lastName: "",
    company: "",
    role: "",
    phone: "",
    address: "",
    zip: "",
    city: "",
    note: "",
    photo: "",
  },
  general: {
    accent: "orange",
    background: "gris",
    imageFit: "contain",
    density: "comfortable",
    textSize: "normal",
    startPage: "/email",
    apps: [...APP_PATHS],
    hiddenApps: [],
    homeBlocks: [homeBlock("unread"), homeBlock("today"), homeBlock("tasks")],
    shortcuts: "ionos",
  },
  mail: {
    layout: "right",
    markRead: "open",
    afterDelete: "list",
    plainText: false,
    remoteImages: "allowed",
    imageSenders: [],
    quoteOriginal: true,
    attachmentReminder: true,
    hiddenFolders: [],
    format: "both",
    fontFamily: "",
    fontSize: 0,
    fontColor: "",
    sendDelay: 0,
    rules: [],
    aways: [],
    safeSenders: [],
    alwaysBcc: "",
    deleteForever: false,
    forwardMode: "inline",
  },
  ai: {
    enabled: true,
    targetLang: "français",
    summaryAuto: false,
    summaryInList: true,
    summaryLength: "short",
    summaryExcluded: [],
    voiceRate: 1,
    dictationLang: "fr-FR",
  },
  calendar: {
    step: 30,
    view: "week",
    weekStart: 1,
    dayStart: 8,
    dayEnd: 19,
    workDays: [1, 2, 3, 4, 5],
    secondZone: "",
  },
  contacts: { nameFormat: "first", maps: "google", autoAdd: false },
};

/** Style de texte par défaut des messages écrits, en CSS ("" si aucun choix). */
export function textStyle({
  fontFamily,
  fontSize,
  fontColor,
}: Pick<Settings["mail"], "fontFamily" | "fontSize" | "fontColor">): string {
  return [
    fontFamily && `font-family:'${fontFamily}',sans-serif`,
    fontSize && `font-size:${fontSize}px`,
    fontColor && `color:${fontColor}`,
  ]
    .filter(Boolean)
    .join(";");
}

/**
 * Applique `patch` sur `base` en ne gardant que des valeurs permises : une
 * donnée venue du navigateur ou d'une ancienne version ne peut rien casser.
 */
export function mergeSettings(base: Settings, patch: unknown): Settings {
  const input = (patch && typeof patch === "object" ? patch : {}) as Record<
    string,
    Record<string, unknown> | undefined
  >;
  return Object.fromEntries(
    Object.entries(RULES).map(([section, rules]) => [
      section,
      Object.fromEntries(
        Object.entries(rules).map(([key, rule]) => [
          key,
          (rule as Rule<unknown>)(input[section]?.[key]) ??
            (base as Record<string, Record<string, unknown>>)[section][key],
        ])
      ),
    ])
  ) as Settings;
}

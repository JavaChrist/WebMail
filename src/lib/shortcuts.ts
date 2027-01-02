/** Raccourcis clavier : profils, touches et lecture d'une frappe. */
export const SHORTCUT_PROFILES = {
  ionos: "IONOS",
  gmail: "Gmail",
  outlook: "Outlook",
  none: "Désactivés",
} as const;
export type ShortcutProfile = keyof typeof SHORTCUT_PROFILES;
type ActiveProfile = Exclude<ShortcutProfile, "none">;

type Keys = string | Record<ActiveProfile, string>;

/**
 * Chaque page propose ses propres actions : une même touche peut donc servir
 * dans plusieurs rubriques. « g i » se tape en deux fois.
 */
export const SHORTCUT_GROUPS = [
  {
    title: "Partout",
    items: [
      { id: "help", label: "Afficher cette aide", keys: "?" },
      { id: "search", label: "Rechercher", keys: "/" },
      { id: "openMail", label: "Ouvrir le courrier", keys: "ctrl+alt+m" },
      { id: "openCalendar", label: "Ouvrir l'agenda", keys: "ctrl+alt+c" },
      { id: "openContacts", label: "Ouvrir les contacts", keys: "ctrl+alt+a" },
      { id: "openTasks", label: "Ouvrir les tâches", keys: "ctrl+alt+t" },
      { id: "openHome", label: "Ouvrir l'accueil", keys: "ctrl+alt+p" },
      { id: "openSettings", label: "Ouvrir les réglages", keys: "ctrl+alt+s" },
    ],
  },
  {
    title: "Courrier",
    items: [
      { id: "mailNew", label: "Nouveau courriel", keys: { ionos: "c", gmail: "c", outlook: "n" } },
      { id: "mailInbox", label: "Boîte de réception", keys: "g i" },
      { id: "mailSent", label: "Messages envoyés", keys: { ionos: "g t", gmail: "g t", outlook: "g s" } },
      { id: "mailDrafts", label: "Brouillons", keys: "g d" },
      { id: "mailNext", label: "Message suivant", keys: { ionos: "j", gmail: "j", outlook: "ctrl+." } },
      { id: "mailPrevious", label: "Message précédent", keys: { ionos: "k", gmail: "k", outlook: "ctrl+," } },
      { id: "mailReply", label: "Répondre", keys: "r" },
      { id: "mailReplyAll", label: "Répondre à tous", keys: { ionos: "shift+r", gmail: "a", outlook: "shift+r" } },
      { id: "mailForward", label: "Transférer", keys: { ionos: "f", gmail: "f", outlook: "shift+f" } },
      { id: "mailArchive", label: "Archiver", keys: { ionos: "a", gmail: "e", outlook: "e" } },
      { id: "mailDelete", label: "Supprimer", keys: { ionos: "delete", gmail: "#", outlook: "delete" } },
      { id: "mailRead", label: "Marquer comme lu", keys: { ionos: "i", gmail: "shift+i", outlook: "q" } },
      { id: "mailUnread", label: "Marquer comme non lu", keys: { ionos: "u", gmail: "shift+u", outlook: "u" } },
      { id: "mailStar", label: "Ajouter ou retirer l'étoile", keys: { ionos: "s", gmail: "s", outlook: "insert" } },
      { id: "mailSpam", label: "Signaler comme spam", keys: { ionos: "q", gmail: "!", outlook: "j" } },
      { id: "mailNotSpam", label: "Ce n'est pas un spam", keys: "p" },
    ],
  },
  {
    title: "Agenda",
    items: [
      { id: "calendarNew", label: "Nouveau rendez-vous", keys: "c" },
      { id: "calendarDay", label: "Vue jour", keys: "d" },
      { id: "calendarWeek", label: "Vue semaine", keys: "w" },
      { id: "calendarMonth", label: "Vue mois", keys: "m" },
      { id: "calendarList", label: "Vue liste", keys: { ionos: "l", gmail: "a", outlook: "l" } },
      { id: "calendarNext", label: "Période suivante", keys: "n" },
      { id: "calendarPrevious", label: "Période précédente", keys: "p" },
      { id: "calendarToday", label: "Aujourd'hui", keys: "t" },
    ],
  },
  {
    title: "Contacts et tâches",
    items: [
      { id: "contactNew", label: "Nouveau contact", keys: { ionos: "c", gmail: "c", outlook: "n" } },
      { id: "taskNew", label: "Nouvelle tâche", keys: { ionos: "c", gmail: "c", outlook: "n" } },
    ],
  },
] as const satisfies readonly {
  title: string;
  items: readonly { id: string; label: string; keys: Keys }[];
}[];

export type ShortcutId = (typeof SHORTCUT_GROUPS)[number]["items"][number]["id"];

/** Dans une fenêtre de saisie ; traités sur place, pas par `matchShortcut`. */
export const WRITING_SHORTCUTS = [
  { label: "Envoyer, ou enregistrer", keys: "ctrl+enter" },
  { label: "Gras", keys: "ctrl+b" },
  { label: "Italique", keys: "ctrl+i" },
  { label: "Souligné", keys: "ctrl+u" },
  { label: "Insérer un lien", keys: "ctrl+k" },
];

export const keysOf = (keys: Keys, profile: ActiveProfile): string =>
  typeof keys === "string" ? keys : keys[profile];

type KeyPress = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "getModifierState"
>;

/**
 * Frappe sous la forme « ctrl+alt+m ». On lit le caractère produit, pas la place
 * de la touche : « ? » ou « # » demandent Maj ou AltGr selon le clavier, ce
 * n'est pas à préciser. Maj ne compte donc que pour les lettres et les touches
 * nommées.
 */
export function pressToken(e: KeyPress): string {
  const key = e.key.toLowerCase();
  const symbol = key.length === 1 && !/[a-z]/.test(key);
  const typed = symbol && e.getModifierState("AltGraph");
  return [
    (e.ctrlKey || e.metaKey) && !typed && "ctrl",
    e.altKey && !typed && "alt",
    e.shiftKey && !symbol && "shift",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

/** Première touche d'un raccourci en deux temps. */
export const isPrefix = (token: string) => token === "g";

/** Actions du profil pour une frappe ; `prefix` : la touche tapée juste avant. */
export function matchShortcut(
  profile: ShortcutProfile,
  token: string,
  prefix = ""
): ShortcutId[] {
  if (profile === "none") return [];
  const keys = prefix ? `${prefix} ${token}` : token;
  return SHORTCUT_GROUPS.flatMap(({ items }) =>
    items.filter((item) => keysOf(item.keys, profile) === keys).map((item) => item.id)
  );
}

const KEY_NAMES: Record<string, string> = {
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Maj",
  enter: "Entrée",
  delete: "Suppr",
  insert: "Inser",
};

/** « g i » → [["G"], ["I"]] ; « shift+r » → [["Maj", "R"]]. */
export const keyLabels = (keys: string): string[][] =>
  keys.split(" ").map((step) => step.split("+").map((k) => KEY_NAMES[k] ?? k.toUpperCase()));

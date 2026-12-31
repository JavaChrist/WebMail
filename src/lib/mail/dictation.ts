/** Ponctuation dite à voix haute, en français. */
const COMMANDS: [RegExp, string][] = [
  [/\bnouveau paragraphe\b/gi, "\n\n"],
  [/(?<!\p{L})(?:retour à la ligne|nouvelle ligne|à la ligne)(?!\p{L})/giu, "\n"],
  [/\bpoint d['’ ]\s?interrogation\b/gi, " ?"],
  [/\bpoint d['’ ]\s?exclamation\b/gi, " !"],
  [/\bpoints de suspension\b/gi, "…"],
  [/\bpoint[- ]virgule\b/gi, " ;"],
  [/\bdeux[- ]points\b/gi, " :"],
  [/\bvirgule\b/gi, ","],
  [/\bouvrez la parenthèse\b/gi, "("],
  [/\bfermez la parenthèse\b/gi, ")"],
  // « point » seul est aussi un mot courant : pris en compte en fin de phrase.
  [/\s+point(?=\s*(?:\n|$))/gi, "."],
];

/** Remplace les ordres de ponctuation par leurs signes. */
export function spokenPunctuation(text: string, lang: string): string {
  if (!lang.startsWith("fr")) return text.trim();
  const result = COMMANDS.reduce((t, [words, sign]) => t.replace(words, sign), text);
  return result
    .replace(/[ \t]+([,.…)])/g, "$1")
    .replace(/\([ \t]+/g, "(")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]+|[ \t]+$/g, "");
}

/** Raccorde le texte dicté à ce qui précède le curseur : espace et majuscules. */
export function joinDictation(before: string, text: string): string {
  const starts = !before.trim() || /[.!?…]\s*$/.test(before);
  const space = before && !/[\s(]$/.test(before) && !/^[,.…)\n]/.test(text) ? " " : "";
  const upper = (t: string) =>
    t.replace(/([.!?…]\s+|\n+)(\p{Ll})/gu, (_, end, letter) => end + letter.toUpperCase());
  const joined = upper(text);
  return space + (starts ? joined.replace(/^\p{Ll}/u, (l) => l.toUpperCase()) : joined);
}

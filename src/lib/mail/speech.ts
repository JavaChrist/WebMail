import { unescapeText } from "./translationMarkup";

/** Langues lues et dictées ; `words` : mots courants qui les distinguent. */
export const SPEECH_LANGUAGES = [
  { value: "fr-FR", label: "Français", words: "le la les des une est vous nous pour dans avec sur votre que qui ce cette et je merci bonjour" },
  { value: "en-US", label: "Anglais", words: "the and you your is are for with this that have will from our we of to it please thank hello" },
  { value: "es-ES", label: "Espagnol", words: "el los las una es usted para con su por del que y en gracias hola nuestro este se al" },
  { value: "de-DE", label: "Allemand", words: "der die das und ist sie wir für mit ein eine nicht ihre von zu den im auf danke hallo" },
  { value: "it-IT", label: "Italien", words: "il gli della di che è per con una sono suo nel alla del e non grazie ciao questo si" },
  { value: "pt-BR", label: "Portugais", words: "o os as uma é você para com seu por do da que e em não obrigado olá nosso este" },
] as const;
export type SpeechLang = (typeof SPEECH_LANGUAGES)[number]["value"];

/** Au-delà, certains navigateurs coupent la voix en pleine phrase. */
const MAX_CHUNK = 200;

/** Langue la plus probable du texte ; français dans le doute. */
export function guessLanguage(text: string): SpeechLang {
  const words = text.toLowerCase().slice(0, 4000).match(/\p{L}+/gu) ?? [];
  let best: SpeechLang = "fr-FR";
  let most = 0;
  for (const { value, words: common } of SPEECH_LANGUAGES) {
    const known = new Set(common.split(" "));
    const score = words.filter((w) => known.has(w)).length;
    if (score > most) [best, most] = [value, score];
  }
  return best;
}

/** Texte à prononcer d'un passage : sans repères, ni adresses web illisibles. */
export function speakableText(source: string): string {
  return unescapeText(source.replace(/<x\d+\s*\/>/g, " ").replace(/<\/?g\d+>/g, ""))
    .replace(/(https?:\/\/|www\.)\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Coupe aux fins de phrase, sinon aux virgules, sinon entre deux mots. */
export function speechChunks(text: string, max = MAX_CHUNK): string[] {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max + 1);
    const cut = [/^.*[.!?…](?=\s)/s, /^.*[,;:](?=\s)/s, /^.*(?=\s)/s]
      .map((end) => head.match(end)?.[0].length ?? 0)
      .find((length) => length > 0);
    chunks.push(rest.slice(0, cut || max).trim());
    rest = rest.slice(cut || max).trim();
  }
  return rest ? [...chunks, rest] : chunks;
}

type Voice = Pick<SpeechSynthesisVoice, "voiceURI" | "name" | "lang" | "localService" | "default">;

const base = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];

/** Voix d'une langue, celles de l'appareil d'abord. */
export const voicesFor = <T extends Voice>(voices: readonly T[], lang: string): T[] =>
  voices
    .filter((v) => base(v.lang) === base(lang))
    .sort((a, b) => Number(b.localService) - Number(a.localService));

/**
 * Voix choisie si elle parle la langue du texte. Sinon une voix de l'appareil :
 * une voix en ligne reçoit le texte lu, elle n'est prise que sur choix.
 */
export function pickVoice<T extends Voice>(
  voices: readonly T[],
  lang: string,
  chosen: string
): T | undefined {
  const list = voicesFor(voices, lang);
  const local = list.filter((v) => v.localService);
  return list.find((v) => v.voiceURI === chosen) ?? local.find((v) => v.default) ?? list[0];
}

/** « Microsoft Denise Online (Natural) - French (France) » → « Denise ». */
export function voiceLabel(voice: Voice): string {
  const name = voice.name
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/\s+Online\b.*$/i, "")
    .trim();
  const region = voice.lang.split(/[-_]/)[1]?.toUpperCase();
  const country = region && region !== "FR" && /^[A-Z]{2}$/.test(region)
    ? new Intl.DisplayNames(["fr"], { type: "region" }).of(region)
    : "";
  const notes = [country, voice.localService ? "" : "en ligne"].filter(Boolean).join(", ");
  return notes ? `${name} (${notes})` : name;
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Gardée ici : certains navigateurs oublient une lecture que rien ne retient. */
let current: SpeechSynthesisUtterance | null = null;

/** Lit les textes l'un après l'autre. Renvoie de quoi arrêter. */
export function speak(
  texts: string[],
  options: {
    lang: string;
    voice?: SpeechSynthesisVoice;
    rate: number;
    onStart?: (index: number) => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): () => void {
  const synth = window.speechSynthesis;
  let stopped = false;
  if (synth.speaking || synth.pending) synth.cancel();
  const say = (index: number) => {
    if (stopped) return;
    if (index >= texts.length) {
      stopped = true;
      options.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(texts[index]);
    utterance.lang = options.voice?.lang ?? options.lang;
    if (options.voice) utterance.voice = options.voice;
    utterance.rate = options.rate;
    utterance.onend = () => say(index + 1);
    utterance.onerror = () => {
      if (stopped) return;
      stopped = true;
      options.onError?.();
    };
    current = utterance;
    options.onStart?.(index);
    synth.speak(utterance);
  };
  say(0);
  return () => {
    if (stopped) return;
    stopped = true;
    if (current) synth.cancel();
    current = null;
  };
}

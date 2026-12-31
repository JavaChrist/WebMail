import { unescapeText } from "./translationMarkup";

/**
 * Correction d'un passage, mot à mot : une chaîne est un texte inchangé, une
 * paire une correction, que l'utilisateur peut refuser.
 */
export type Piece = string | { before: string; after: string };

interface Token {
  type: "same" | "removed" | "added";
  text: string;
}

const TOKEN = /&(?:lt|gt|amp);|\s+|[\p{L}\p{M}\p{N}]+|[^\s]/gu;
const MARKER = /<\/?[gx]\d+\s*\/?>/g;

/** Apostrophes et espaces changent souvent sans que ce soit une correction. */
const normalize = (token: string) => token.replace(/[’‘ʼ]/g, "'").replace(/\s+/g, " ");

/** Texte lisible d'un morceau : sans repères ni caractères protégés. */
export const readable = (text: string) =>
  unescapeText(text.replace(/<x\d+\s*\/>/g, " ").replace(MARKER, ""));

/** Plus longue suite commune : liste de morceaux gardés, retirés, ajoutés. */
function diffTokens(before: string[], after: string[]): Token[] {
  const a = before.map(normalize);
  const b = after.map(normalize);
  const parts: Token[] = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    parts.push({ type: "same", text: before[start++] });
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const width = endB - start + 1;
  const common = new Uint16Array((endA - start + 1) * width);
  const at = (i: number, j: number) => (i - start) * width + (j - start);
  for (let i = endA - 1; i >= start; i--) {
    for (let j = endB - 1; j >= start; j--) {
      common[at(i, j)] =
        a[i] === b[j]
          ? common[at(i + 1, j + 1)] + 1
          : Math.max(common[at(i + 1, j)], common[at(i, j + 1)]);
    }
  }
  let i = start;
  let j = start;
  while (i < endA || j < endB) {
    if (i < endA && j < endB && a[i] === b[j]) {
      parts.push({ type: "same", text: before[i++] });
      j++;
    } else if (j >= endB || (i < endA && common[at(i + 1, j)] >= common[at(i, j + 1)])) {
      parts.push({ type: "removed", text: before[i++] });
    } else {
      parts.push({ type: "added", text: after[j++] });
    }
  }
  for (; i < a.length; i++) parts.push({ type: "same", text: before[i] });
  return parts;
}

/** Regroupe les changements voisins : « les chat dort » donne un seul endroit. */
function group(tokens: Token[]): Piece[] {
  const pieces: Piece[] = [];
  let before = "";
  let after = "";
  const flush = () => {
    if (before || after) pieces.push({ before, after });
    before = after = "";
  };
  tokens.forEach(({ type, text }, i) => {
    if (type === "removed") before += text;
    else if (type === "added") after += text;
    else if (!text.trim() && (before || after) && tokens[i + 1] && tokens[i + 1].type !== "same") {
      before += text;
      after += text;
    } else {
      flush();
      pieces.push(text);
    }
  });
  flush();
  return pieces;
}

/**
 * Compare un passage à sa correction, en gardant les apostrophes et les espaces
 * de l'utilisateur. `null` si les repères de mise en forme ont changé : chaque
 * correction doit pouvoir être refusée sans abîmer le message.
 */
export function correctPassage(source: string, answer: string): Piece[] | null {
  const markers = source.match(MARKER) ?? [];
  const received = answer.match(MARKER) ?? [];
  const same = (a: string, b: string) => a.replace(/\s/g, "") === b.replace(/\s/g, "");
  if (markers.length !== received.length || !markers.every((m, i) => same(m, received[i]))) {
    return null;
  }
  const after = answer.trim().split(MARKER);
  const pieces = source.split(MARKER).flatMap((text, i) => [
    ...group(diffTokens(text.match(TOKEN) ?? [], after[i].match(TOKEN) ?? [])),
    ...(i < markers.length ? [markers[i]] : []),
  ]);
  // Un seul morceau par texte inchangé.
  return pieces.reduce<Piece[]>((all, piece) => {
    const last = all.at(-1);
    if (typeof piece === "string" && typeof last === "string") all[all.length - 1] = last + piece;
    else all.push(piece);
    return all;
  }, []);
}

/** Passage final, une fois les corrections choisies. */
export const mergePieces = (pieces: Piece[], refused: (index: number) => boolean) =>
  pieces
    .map((p, i) => (typeof p === "string" ? p : refused(i) ? p.before : p.after))
    .join("");

/** Raccourcit un texte inchangé, en gardant quelques mots près des corrections. */
export function shorten(text: string, first: boolean, last: boolean, context = 28): string {
  const head = first ? "" : cut(text, context);
  const tail = last ? "" : cut(text, -context);
  return head.length + tail.length + 3 >= text.length ? text : `${head}…${tail}`;
}

/** Début (ou fin, si négatif) du texte, coupé entre deux mots. */
function cut(text: string, size: number): string {
  if (Math.abs(size) >= text.length) return text;
  return size > 0
    ? text.slice(0, size).replace(/\S+$/, "")
    : text.slice(size).replace(/^\S+/, "");
}

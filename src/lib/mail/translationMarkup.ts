/**
 * Texte échangé avec l'assistant : les balises du message y deviennent des
 * repères numérotés, `<g1>…</g1>` (lien, gras…) et `<x2/>` (image, retour à la
 * ligne). Le HTML du message ne quitte donc pas l'écran, et rien de ce que
 * renvoie l'assistant n'est interprété comme du HTML.
 */
export type Marked = string | { id: number; children: Marked[] | null };

const MARKER = /<g(\d+)>|<\/g(\d+)>|<x(\d+)\s*\/>/g;

export const escapeText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const unescapeText = (text: string) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Relit une traduction. `null` si un repère manque, se répète ou se croise :
 * la reconstruction perdrait un lien ou une image.
 * @param pairs numéros des repères `g`  @param voids numéros des repères `x`
 */
export function parseMarked(text: string, pairs: number[], voids: number[]): Marked[] | null {
  const missing = new Set([...pairs.map((id) => `g${id}`), ...voids.map((id) => `x${id}`)]);
  const root: Marked[] = [];
  const stack: { id: number; children: Marked[] }[] = [];
  const add = (item: Marked) => (stack.at(-1)?.children ?? root).push(item);
  let last = 0;
  for (const match of text.matchAll(MARKER)) {
    if (match.index > last) add(unescapeText(text.slice(last, match.index)));
    last = match.index + match[0].length;
    const [, open, close, single] = match;
    if (close) {
      if (stack.pop()?.id !== Number(close)) return null;
      continue;
    }
    if (!missing.delete(open ? `g${open}` : `x${single}`)) return null;
    if (open) {
      const node = { id: Number(open), children: [] };
      add(node);
      stack.push(node);
    } else {
      add({ id: Number(single), children: null });
    }
  }
  if (last < text.length) add(unescapeText(text.slice(last)));
  return stack.length || missing.size ? null : root;
}

/** Répartit les passages en envois courts, pour afficher la traduction au fil de l'eau. */
export function toBatches(texts: string[], maxChars: number, maxItems: number): string[][] {
  const batches: string[][] = [];
  let size = 0;
  for (const text of texts) {
    const current = batches.at(-1);
    if (!current || size + text.length > maxChars || current.length >= maxItems) {
      batches.push([text]);
      size = text.length;
    } else {
      current.push(text);
      size += text.length;
    }
  }
  return batches;
}

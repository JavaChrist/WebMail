import { htmlToPlainText } from "@/lib/mail/text";

const HIDDEN_STYLE =
  /display\s*:\s*none|visibility\s*:\s*hidden|(?:font-size|opacity|max-height)\s*:\s*0(?![.\d]*[1-9])/i;
const QUOTED = /"[^"]*"|'[^']*'/g;
const isHidden = (tag: string) =>
  /\shidden(?=[\s=>/])/i.test(tag.replace(QUOTED, "")) ||
  HIDDEN_STYLE.test(/\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i.exec(tag)?.[1] ?? "");
const VOID = /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;

/**
 * Texte d'un message HTML sans ses parties masquées par un style en ligne. Une
 * feuille de style peut encore en cacher : ce n'est qu'une précaution de plus.
 */
export function visibleText(html: string): string {
  const kept: string[] = [];
  const source = html.replace(/<!--[\s\S]*?-->/g, "");
  const tags = /<(\/?)([a-z][\w:-]*)\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;
  let from = 0;
  let skipped: { name: string; depth: number } | null = null;
  for (let tag = tags.exec(source); tag; tag = tags.exec(source)) {
    const name = tag[2].toLowerCase();
    if (skipped) {
      if (name === skipped.name) skipped.depth += tag[1] ? -1 : 1;
      if (!skipped.depth) {
        skipped = null;
        from = tags.lastIndex;
      }
    } else if (!tag[1] && !VOID.test(name) && isHidden(tag[0])) {
      kept.push(source.slice(from, tag.index));
      skipped = { name, depth: 1 };
    }
  }
  if (!skipped) kept.push(source.slice(from));
  return htmlToPlainText(kept.join(""));
}

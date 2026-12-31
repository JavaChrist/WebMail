/** Fonctions de texte pures, partagées entre le client et le serveur. */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Texte brut → HTML sûr (toujours échappé, retours à la ligne conservés). */
export function plainTextToHtml(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\b[^>]*>/gi, "\n")
    // Un bloc commence à la ligne : « Bonjour<div>suite</div> » fait deux lignes.
    .replace(/<(div|p|ul|ol|li|table|blockquote|h[1-6])\b[^>]*>/gi, "\u0000")
    .replace(/<\/(div|p|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/(^|\n)[ \t]*(?:\u0000[ \t]*)+/g, "$1")
    .replace(/[ \t]*(?:\u0000[ \t]*)+/g, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function makeSnippet(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 160);
}

/** Découpe une saisie « a@x.fr, Jean <b@y.fr>; … » sans casser les guillemets. */
export function splitAddresses(value: string | undefined): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (const char of value ?? "") {
    if (char === '"') quoted = !quoted;
    if ((char === "," || char === ";") && !quoted) {
      out.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

export function parseAddress(value: string): { email: string; name?: string } {
  const match = value.match(/^\s*"?([^"<]*?)"?\s*<([^<>]+)>\s*$/);
  if (!match) return { email: value.trim() };
  const name = match[1].trim();
  return name ? { email: match[2].trim(), name } : { email: match[2].trim() };
}

export function parseAddressList(value: string | undefined) {
  return splitAddresses(value).map(parseAddress);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@<>,;"]+@[^\s@<>,;"]+$/.test(email);
}

/** Formats affichables sans risque d'exécution de script (SVG et HTML exclus). */
export function isPreviewable(contentType: string | undefined): boolean {
  return /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/i.test(contentType ?? "");
}

/**
 * Vrai si le texte écrit annonce une pièce jointe. Le message cité dans une
 * réponse ne compte pas : c'est l'autre qui parlait de la sienne.
 */
export function mentionsAttachment(text: string): boolean {
  const written = text.split(/-{4,} Message (?:original|transféré) -{4,}/)[0];
  return /pi[èe]ces?[ -]jointes?|ci[- ]joint|en annexe|\battached\b/i.test(written);
}

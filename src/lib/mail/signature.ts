import type { Snippet } from "./snippets";

/** Place et retire la signature dans le corps d'un message en cours d'écriture. */

const SIGNATURE = "[data-mail-sig], [data-mail-sig-sep]";
const QUOTE = "[data-mail-quote]";
const SEPARATOR = '<br data-mail-sig-sep="1">';

/** Identifiant de la signature présente ("" : aucune). */
export function currentSignature(root: ParentNode): string {
  return root.querySelector("[data-mail-sig]")?.getAttribute("data-mail-sig") ?? "";
}

/** `html` doit déjà être nettoyé. */
export function placeSignature(
  root: HTMLElement,
  signature: Pick<Snippet, "id" | "position"> | null,
  html = ""
) {
  root.querySelectorAll(SIGNATURE).forEach((node) => node.remove());
  if (!signature) return;
  const box = document.createElement("div");
  box.setAttribute("data-mail-sig", signature.id);
  box.innerHTML = html;
  const quote = signature.position === "above" ? root.querySelector(QUOTE) : null;
  if (quote) {
    quote.before(box);
    box.insertAdjacentHTML("afterend", SEPARATOR);
  } else {
    root.append(box);
    box.insertAdjacentHTML("beforebegin", SEPARATOR + SEPARATOR);
  }
}

/** Texte écrit par l'utilisateur : sans signature ni message cité. */
export function writtenHtml(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(`${SIGNATURE}, ${QUOTE}`).forEach((node) => node.remove());
  return copy.innerHTML;
}

/** Remplace le texte écrit en gardant la signature et le message cité. */
export function replaceWritten(root: HTMLElement, html: string) {
  const kept = Array.from(root.querySelectorAll(`${SIGNATURE}, ${QUOTE}`)).filter(
    (node) => !node.parentElement?.closest(`[data-mail-sig], ${QUOTE}`)
  );
  root.innerHTML = html;
  if (kept.some((n) => n.matches(QUOTE)) && !kept[0].matches("[data-mail-sig-sep]")) {
    root.insertAdjacentHTML("beforeend", "<br><br>");
  }
  root.append(...kept);
}

/** Contenu du corps hors signature, pour savoir s'il a changé. */
export function withoutSignature(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(SIGNATURE).forEach((node) => node.remove());
  return copy.innerHTML;
}

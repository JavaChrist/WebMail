import DOMPurify from "dompurify";

/**
 * Un e-mail est un contenu hostile : son HTML est toujours nettoyé ici avant
 * d'approcher le DOM, et la lecture se fait en plus dans une iframe isolée.
 */
const FORBID_TAGS = [
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "iframe",
  "object",
  "embed",
  "base",
  "meta",
  "link",
  "svg",
  "math",
  "audio",
  "video",
];

/** HTML destiné à l'éditeur : sans feuille de style, qui déborderait sur la page. */
export function sanitizeForEditor(html: string): string {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: [...FORBID_TAGS, "style"],
    ADD_ATTR: ["target"],
    ADD_DATA_URI_TAGS: ["img"],
  });
}

const EXTERNAL = /^\s*(https?:)?\/\//i;

/** Vrai si le message charge des images distantes (souvent des mouchards). */
export function hasRemoteImages(html: string): boolean {
  return (
    /<(img|table|td|body|div)\b[^>]*\b(src|srcset|background)\s*=\s*["']?\s*(https?:)?\/\//i.test(html) ||
    /url\(\s*["']?\s*(https?:)?\/\//i.test(html)
  );
}

interface DocumentOptions {
  /** Autorise le chargement des images distantes. */
  remoteImages: boolean;
  /** En-tête HTML déjà sûr, ajouté avant le message (impression). */
  header?: string;
}

/**
 * Document autonome affiché dans une iframe `sandbox` : pas de script, pas de
 * formulaire, et une CSP qui bloque toute requête sauf, au choix, les images.
 */
export function buildMailDocument(
  html: string,
  { remoteImages, header = "" }: DocumentOptions
): string {
  const clean = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    FORBID_TAGS,
    ADD_DATA_URI_TAGS: ["img"],
  }) as HTMLElement;
  clean.querySelectorAll("a[href], area[href]").forEach((link) => {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  });
  if (!remoteImages) {
    clean.querySelectorAll("img").forEach((img) => {
      img.removeAttribute("srcset");
      if (EXTERNAL.test(img.getAttribute("src") ?? "")) img.removeAttribute("src");
    });
  }
  const body = clean.querySelector("body");
  const styles = Array.from(clean.querySelectorAll("head style"))
    .map((s) => s.outerHTML)
    .join("");
  const attributes = Array.from(body?.attributes ?? [])
    .map((a) => ` ${a.name}="${a.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`)
    .join("");
  const csp = `default-src 'none'; img-src data:${remoteImages ? " https: http:" : ""}; style-src 'unsafe-inline'`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>html{background:#fff;color:#111827}body{margin:0;padding:4px;font:14px/1.5 Arial,Helvetica,sans-serif;overflow-wrap:break-word}img{max-width:100%}pre{white-space:pre-wrap}</style>${styles}</head><body${attributes}>${header}${body?.innerHTML ?? ""}</body></html>`;
}

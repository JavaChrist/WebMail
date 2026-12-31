import { escapeText, parseMarked, type Marked } from "./translationMarkup";

/** Suite de textes et d'éléments en ligne : une phrase ou un paragraphe. */
export interface Passage {
  nodes: Node[];
  source: string;
  /** Éléments d'origine, par numéro de repère. */
  elements: Map<number, Element>;
  pairs: number[];
  voids: number[];
  /** Espaces retirés autour du texte envoyé. */
  before: string;
  after: string;
}

const SKIPPED = new Set(["STYLE", "SCRIPT", "TITLE", "NOSCRIPT", "TEMPLATE"]);
const HAS_LETTER = /\p{L}/u;
const ONLY_ADDRESS = /^(https?:\/\/|www\.)\S+$|^\S+@\S+\.\S+$/i;

const isText = (node: Node): node is Text => node.nodeType === 3;
const isElement = (node: Node): node is Element => node.nodeType === 1;
const hasLetter = (node: Node) => HAS_LETTER.test(node.textContent ?? "");

function toPassage(nodes: Node[], style: (el: Element) => CSSStyleDeclaration): Passage | null {
  const elements = new Map<number, Element>();
  const pairs: number[] = [];
  const voids: number[] = [];
  const write = (node: Node): string => {
    if (isText(node)) {
      const parent = node.parentElement;
      const keep = !!parent && style(parent).whiteSpace.startsWith("pre");
      return escapeText(keep ? node.data : node.data.replace(/[ \t\r\n\f]+/g, " "));
    }
    if (!isElement(node)) return "";
    const id = elements.size + 1;
    elements.set(id, node);
    if (!hasLetter(node)) {
      voids.push(id);
      return `<x${id}/>`;
    }
    pairs.push(id);
    return `<g${id}>${Array.from(node.childNodes).map(write).join("")}</g${id}>`;
  };
  const text = nodes.map((n) => n.textContent ?? "").join("").trim();
  if (!HAS_LETTER.test(text) || ONLY_ADDRESS.test(text)) return null;
  const marked = nodes.map(write).join("");
  const source = marked.trim();
  const start = marked.indexOf(source);
  return {
    nodes,
    source,
    elements,
    pairs,
    voids,
    before: marked.slice(0, start),
    after: marked.slice(start + source.length),
  };
}

function computedStyle(root: Element) {
  const view = root.ownerDocument.defaultView!;
  const styles = new Map<Element, CSSStyleDeclaration>();
  return (el: Element) => {
    let style = styles.get(el);
    if (!style) styles.set(el, (style = view.getComputedStyle(el)));
    return style;
  };
}

/** Découpe le message en passages, sans rien modifier. */
export function collectPassages(root: Element): Passage[] {
  const style = computedStyle(root);
  const isInline = (el: Element): boolean =>
    /^(inline|contents)/.test(style(el).display) && Array.from(el.children).every(isInline);
  const passages: Passage[] = [];

  const visit = (parent: Element) => {
    let run: Node[] = [];
    const flush = () => {
      // Sans les images et retours à la ligne du bord, ni l'élément qui entoure
      // tout : moins de repères, donc moins de risques à la traduction.
      const start = run.findIndex(hasLetter);
      const nodes = start < 0 ? [] : run.slice(start, run.findLastIndex(hasLetter) + 1);
      run = [];
      if (nodes.length === 1 && isElement(nodes[0])) return visit(nodes[0]);
      const passage = nodes.length ? toPassage(nodes, style) : null;
      if (passage) passages.push(passage);
    };
    for (const node of Array.from(parent.childNodes)) {
      if (isText(node)) run.push(node);
      else if (!isElement(node)) continue;
      else if (SKIPPED.has(node.tagName) || style(node).display === "none") flush();
      else if (node.tagName === "BR") {
        // Une ligne vide sépare deux paragraphes ; un retour seul reste dans la phrase.
        const previous = run.filter((n) => !isText(n) || n.data.trim()).at(-1);
        if (previous && isElement(previous) && previous.tagName === "BR") flush();
        else run.push(node);
      } else if (isInline(node)) run.push(node);
      else {
        flush();
        visit(node);
      }
    }
    flush();
  };
  visit(root);
  return passages;
}

/** Un passage par texte : dernier recours quand les repères reviennent abîmés. */
export function splitPassage(passage: Passage): Passage[] {
  const texts: Passage[] = [];
  const style = computedStyle(passage.nodes[0].ownerDocument!.body);
  const visit = (node: Node) => {
    if (isText(node)) {
      const part = toPassage([node], style);
      if (part) texts.push(part);
    } else node.childNodes.forEach(visit);
  };
  passage.nodes.forEach(visit);
  return texts;
}

/** Remplace le passage par sa traduction. Faux si elle est inutilisable. */
export function applyTranslation(passage: Passage, translated: string): boolean {
  const tree = parseMarked(translated.trim(), passage.pairs, passage.voids);
  const parent = passage.nodes[0].parentNode;
  if (!tree || !parent) return false;
  const doc = passage.nodes[0].ownerDocument!;
  const build = (item: Marked): Node => {
    if (typeof item === "string") return doc.createTextNode(item);
    const original = passage.elements.get(item.id)!;
    if (!item.children) return original;
    const copy = original.cloneNode(false);
    copy.appendChild(fragment(item.children));
    return copy;
  };
  const fragment = (items: Marked[]) => {
    const result = doc.createDocumentFragment();
    items.forEach((item) => result.appendChild(build(item)));
    return result;
  };
  const anchor = doc.createTextNode(passage.before);
  parent.insertBefore(anchor, passage.nodes[0]);
  // Retirer d'abord l'ancien texte : images et retours à la ligne sont réutilisés.
  passage.nodes.forEach((node) => node.parentNode?.removeChild(node));
  const content = fragment(tree);
  content.appendChild(doc.createTextNode(passage.after));
  parent.insertBefore(content, anchor.nextSibling);
  return true;
}

const HIGHLIGHT = "webmail-ia";

/**
 * Colore les passages en cours de traduction, sans toucher au message : un
 * navigateur trop ancien n'affiche simplement pas la couleur.
 */
export function highlightPassages(doc: Document, passages: Passage[]) {
  const view = doc.defaultView;
  if (!view?.CSS?.highlights || !view.Highlight) return;
  if (!passages.length) {
    view.CSS.highlights.delete(HIGHLIGHT);
    return;
  }
  if (!doc.getElementById(HIGHLIGHT)) {
    const style = doc.createElement("style");
    style.id = HIGHLIGHT;
    style.textContent = `::highlight(${HIGHLIGHT}) { background-color: #fbd0b5; color: #7c2d12; }`;
    doc.head.appendChild(style);
  }
  const ranges = passages.map(({ nodes }) => {
    const range = doc.createRange();
    range.setStartBefore(nodes[0]);
    range.setEndAfter(nodes[nodes.length - 1]);
    return range;
  });
  view.CSS.highlights.set(HIGHLIGHT, new view.Highlight(...ranges));
}

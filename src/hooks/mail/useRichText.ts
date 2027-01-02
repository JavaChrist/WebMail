"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askText } from "@/lib/dialogs";
import { prepareImage } from "@/lib/mail/editorImage";
import { sanitizeForEditor } from "@/lib/mail/mailHtml";

/**
 * Commandes de mise en forme d'une zone `contentEditable`. La sélection est
 * gardée quand une liste ou un choix de couleur prend le curseur.
 */
export function useRichText(
  editor: React.RefObject<HTMLDivElement | null>,
  onChange: (html: string) => void,
  onError: (message: string) => void
) {
  const range = useRef<Range | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  const remember = useCallback(() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !editor.current) return;
    const current = selection.getRangeAt(0);
    if (editor.current.contains(current.commonAncestorContainer)) range.current = current;
  }, [editor]);

  useEffect(() => {
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, [remember]);

  const changed = useCallback(() => {
    if (editor.current) onChange(editor.current.innerHTML);
  }, [editor, onChange]);

  const exec = useCallback(
    (command: string, value?: string) => {
      const el = editor.current;
      if (!el) return;
      el.focus();
      const selection = window.getSelection();
      if (range.current && el.contains(range.current.commonAncestorContainer)) {
        selection?.removeAllRanges();
        selection?.addRange(range.current);
      } else {
        // Jamais cliqué : on écrit au début, avant la signature.
        selection?.collapse(el, 0);
      }
      if (command === "fontSize") {
        // La commande ne connaît que 7 tailles : on la convertit en pixels.
        document.execCommand("styleWithCSS", false, "false");
        document.execCommand("fontSize", false, "7");
        el.querySelectorAll('font[size="7"]').forEach((font) => {
          const span = document.createElement("span");
          span.style.fontSize = `${value}px`;
          span.append(...Array.from(font.childNodes));
          font.replaceWith(span);
        });
      } else {
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand(command, false, value);
      }
      // Sans attendre l'événement : une autre commande peut suivre aussitôt.
      remember();
      changed();
    },
    [editor, changed, remember]
  );

  /** Texte de la ligne en cours, avant le curseur. */
  const textBefore = useCallback((): string => {
    const el = editor.current;
    const caret = range.current;
    if (!el || !caret || !el.contains(caret.startContainer)) return "";
    const node = caret.startContainer;
    const parent = node instanceof Element ? node : node.parentElement;
    const block = parent?.closest("p, div, li, td, blockquote, h1, h2, h3") ?? el;
    const before = document.createRange();
    before.setStart(el.contains(block) ? block : el, 0);
    before.setEnd(caret.startContainer, caret.startOffset);
    const box = document.createElement("div");
    box.append(before.cloneContents());
    box.querySelectorAll("br, div, p").forEach((br) => br.before("\n"));
    return (box.textContent ?? "").split("\n").pop()!.replace(/\u00a0/g, " ");
  }, [editor]);

  const insertImage = useCallback(
    async (file: Blob, replaced?: HTMLImageElement | null) => {
      try {
        const { url, width } = await prepareImage(file);
        if (replaced?.isConnected) {
          replaced.src = url;
          if (!replaced.getAttribute("width")) replaced.width = Math.min(width, 320);
          changed();
        } else {
          exec("insertHTML", `<img src="${url}" alt="" width="${Math.min(width, 320)}">`);
        }
      } catch (error) {
        onError(error instanceof Error ? error.message : "Cette image n'est pas lisible");
      }
    },
    [exec, changed, onError]
  );

  const insertLink = useCallback(async () => {
    const url = await askText({
      title: "Insérer un lien",
      field: { label: "Adresse du lien", value: "https://" },
      confirmLabel: "Insérer",
    });
    // Une fois la fenêtre fermée : elle rend d'abord le curseur au bouton.
    if (url) setTimeout(() => exec("createLink", url), 50);
  }, [exec]);

  const onPaste = useCallback(
    (e: React.ClipboardEvent) => {
      const html = e.clipboardData.getData("text/html");
      const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
      // « Copier l'image » donne le fichier et son adresse : le fichier suffit.
      if (file && !html.replace(/<[^>]*>/g, "").trim()) {
        e.preventDefault();
        insertImage(file);
      } else if (html) {
        e.preventDefault();
        exec("insertHTML", sanitizeForEditor(html));
      }
    },
    [exec, insertImage]
  );

  const onClick = useCallback((e: React.MouseEvent) => {
    setImage(e.target instanceof HTMLImageElement ? e.target : null);
  }, []);

  return { exec, textBefore, insertImage, insertLink, image, setImage, changed, editorProps: { onPaste, onClick } };
}

export type RichText = ReturnType<typeof useRichText>;

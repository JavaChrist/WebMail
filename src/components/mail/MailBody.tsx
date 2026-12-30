"use client";

import { useMemo, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import type { MailMessage } from "@/types/mail";
import { buildMailDocument, hasRemoteImages } from "@/lib/mail/mailHtml";
import { plainTextToHtml } from "@/lib/mail/text";

/**
 * Corps d'un message, dans une iframe isolée : aucun script ne s'y exécute et
 * ses styles ne peuvent pas déborder sur l'application. À monter avec
 * `key={message.id}` pour repartir images bloquées à chaque message.
 */
export default function MailBody({ message }: { message: MailMessage }) {
  const { isDarkMode } = useTheme();
  const [showImages, setShowImages] = useState(false);
  const [height, setHeight] = useState(200);
  const observer = useRef<ResizeObserver | null>(null);

  const html =
    message.contentHtml ||
    plainTextToHtml(message.contentText || "(message vide)");
  const blocked = !showImages && hasRemoteImages(html);
  const document = useMemo(
    () => buildMailDocument(html, { remoteImages: showImages }),
    [html, showImages]
  );

  const fitHeight = (frame: HTMLIFrameElement) => {
    observer.current?.disconnect();
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    const measure = () => {
      // `scrollHeight` du body : celui de html vaut au moins la hauteur du cadre.
      const style = doc.defaultView?.getComputedStyle(doc.body);
      const margins =
        parseFloat(style?.marginTop ?? "0") + parseFloat(style?.marginBottom ?? "0");
      setHeight(Math.min(Math.ceil(doc.body.scrollHeight + margins) + 20, 30000));
    };
    measure();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(doc.body);
  };

  return (
    <div>
      {blocked && (
        <div
          className={`flex flex-wrap items-center gap-2 mb-3 px-3 py-2 rounded-lg text-sm ${
            isDarkMode ? "bg-gray-800" : "bg-gray-100"
          }`}
        >
          <ImageOff size={16} className="opacity-60 flex-shrink-0" />
          <span className="flex-1 min-w-[12rem]">
            Images distantes bloquées : elles peuvent signaler votre lecture à
            l&apos;expéditeur.
          </span>
          <button
            type="button"
            onClick={() => setShowImages(true)}
            className="font-medium text-blue-500 hover:underline"
          >
            Afficher les images
          </button>
        </div>
      )}
      <iframe
        title="Contenu du message"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={document}
        onLoad={(e) => fitHeight(e.currentTarget)}
        style={{ height }}
        className="w-full rounded-lg bg-white border-0"
      />
    </div>
  );
}

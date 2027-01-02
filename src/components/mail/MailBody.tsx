"use client";

import { useMemo, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { forwardKeyDown } from "@/hooks/useShortcuts";
import type { MailMessage } from "@/types/mail";
import { buildMailDocument, hasRemoteImages } from "@/lib/mail/mailHtml";
import { htmlToPlainText, plainTextToHtml } from "@/lib/mail/text";

const BAR_BUTTON =
  "min-h-[36px] rounded-lg px-2.5 font-semibold text-accent-text hover:bg-subtle";

/**
 * Corps d'un message, dans une iframe isolée : aucun script ne s'y exécute et
 * ses styles ne peuvent pas déborder sur l'application. À monter avec
 * `key={message.id}` pour repartir images bloquées à chaque message.
 */
export default function MailBody({
  message,
  frameRef,
  onFrameLoad,
}: {
  message: MailMessage;
  /** Cadre du message, pour le traduire sur place. */
  frameRef?: React.Ref<HTMLIFrameElement>;
  onFrameLoad?: () => void;
}) {
  const { settings, update } = useSettings();
  const { plainText, remoteImages, imageSenders } = settings.mail;
  const sender = message.from.email.trim().toLowerCase();
  const [accepted, setAccepted] = useState(false);
  const showImages =
    accepted ||
    remoteImages === "always" ||
    (remoteImages === "allowed" && imageSenders.includes(sender));
  const [height, setHeight] = useState(200);
  const observer = useRef<ResizeObserver | null>(null);

  const html =
    message.contentHtml && !plainText
      ? message.contentHtml
      : plainTextToHtml(
          message.contentText ||
            htmlToPlainText(message.contentHtml ?? "") ||
            "(message vide)"
        );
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
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border py-1.5 pl-3.5 pr-1.5 text-[13px] text-muted">
          <ImageOff size={17} className="flex-none" />
          <span className="flex-[1_1_200px]">
            Images externes bloquées pour éviter le pistage.
          </span>
          <button
            type="button"
            onClick={() => setAccepted(true)}
            className={BAR_BUTTON}
          >
            Afficher
          </button>
          {remoteImages === "allowed" && sender && (
            <button
              type="button"
              onClick={() =>
                update("mail", { imageSenders: [...imageSenders, sender] })
              }
              className={BAR_BUTTON}
            >
              Toujours pour cet expéditeur
            </button>
          )}
        </div>
      )}
      <iframe
        ref={frameRef}
        title="Contenu du message"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={document}
        onLoad={(e) => {
          fitHeight(e.currentTarget);
          e.currentTarget.contentDocument?.addEventListener("keydown", forwardKeyDown);
          onFrameLoad?.();
        }}
        style={{ height }}
        className="w-full rounded-lg bg-white border-0"
      />
    </div>
  );
}

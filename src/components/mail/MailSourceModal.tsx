"use client";

import { useEffect, useState } from "react";
import { X, Copy, Check } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import type { MailMessage } from "@/types/mail";
import { fetchSource } from "@/lib/mail/messageExport";

/** Au-delà, l'affichage fige le navigateur (pièces jointes en base64). */
const MAX_SOURCE_CHARS = 300_000;

interface MailSourceModalProps {
  message: MailMessage | null;
  onClose: () => void;
}

export default function MailSourceModal({
  message,
  onClose,
}: MailSourceModalProps) {
  const { isDarkMode } = useTheme();
  const [copied, setCopied] = useState(false);
  const [source, setSource] = useState("");

  useEffect(() => {
    if (!message) return;
    let cancelled = false;
    setSource("Chargement…");
    fetchSource(message)
      .then((blob) => blob.text())
      .catch((error: Error) => `Source indisponible : ${error.message}`)
      .then((text) => {
        if (cancelled) return;
        setSource(
          text.length > MAX_SOURCE_CHARS
            ? `${text.slice(0, MAX_SOURCE_CHARS)}\n\n[… suite masquée : téléchargez le .eml pour la source complète]`
            : text
        );
      });
    return () => {
      cancelled = true;
    };
  }, [message]);

  if (!message) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[120] p-4">
      <div
        className={`w-full max-w-3xl max-h-[85vh] flex flex-col rounded-xl ${
          isDarkMode ? "bg-gray-800 text-white" : "bg-white text-gray-900"
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${
            isDarkMode ? "border-gray-700" : "border-gray-200"
          }`}
        >
          <h2 className="text-lg font-semibold">Source du message</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm ${
                isDarkMode ? "hover:bg-gray-700" : "hover:bg-gray-100"
              }`}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copié" : "Copier"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-black/10"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          <pre
            className={`text-xs whitespace-pre-wrap break-all font-mono p-3 rounded-lg ${
              isDarkMode ? "bg-gray-900" : "bg-gray-50"
            }`}
          >
            {source}
          </pre>
        </div>
      </div>
    </div>
  );
}

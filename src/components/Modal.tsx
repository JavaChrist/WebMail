"use client";

import { Dialog } from "@headlessui/react";
import { X } from "lucide-react";

/**
 * Fenêtre de saisie au-dessus de la page. Échap ou un clic à côté ne la ferment
 * pas : une saisie commencée ne se perd que par un choix explicite. `dismissable` l'autorise pour une simple
 * question, où renoncer ne perd rien.
 */
export default function Modal({
  title,
  onClose,
  width = "sm:max-w-2xl",
  footer,
  dismissable = false,
  children,
}: {
  title: React.ReactNode;
  onClose: () => void;
  width?: string;
  footer?: React.ReactNode;
  dismissable?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onClose={() => dismissable && onClose()} className="relative z-[120]">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-4">
        <Dialog.Panel
          className={`flex max-h-[100dvh] w-full flex-col rounded-t-2xl bg-surface pt-safe text-ink shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:pt-0 ${width}`}
        >
          <div className="flex min-h-[64px] flex-none items-center gap-2 pl-5 pr-2.5 sm:pl-6">
            <Dialog.Title className="min-w-0 flex-1 font-title text-lg font-semibold">
              {title}
            </Dialog.Title>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-11 w-11 flex-none items-center justify-center rounded-lg hover:bg-subtle"
            >
              <X size={20} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1 sm:px-6">{children}</div>
          {footer && (
            <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-t px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3.5 sm:px-6">
              {footer}
            </div>
          )}
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}

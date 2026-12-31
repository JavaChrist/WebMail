"use client";

import { useState, useSyncExternalStore } from "react";
import Modal from "@/components/Modal";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { currentDialog, subscribeDialogs, type PendingDialog } from "@/lib/dialogs";

function DialogForm({ dialog }: { dialog: PendingDialog }) {
  const [value, setValue] = useState(dialog.field?.value ?? "");
  useUnsavedWork(true);
  const cancel = () => dialog.answer(null);

  return (
    <Modal width="sm:max-w-md" title={dialog.title} onClose={cancel} dismissable>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dialog.answer(value);
        }}
      >
        {dialog.message && <p className="text-sm leading-relaxed">{dialog.message}</p>}
        {dialog.field && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {dialog.field.label}
            <input
              type="text"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="min-h-[44px] rounded-[9px] border bg-surface px-3 text-base font-normal sm:text-sm"
            />
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-5">
          {!dialog.notice && (
            <button
              type="button"
              autoFocus={dialog.destructive}
              onClick={cancel}
              className="min-h-[44px] rounded-[10px] border px-4 text-sm font-semibold hover:bg-subtle"
            >
              Annuler
            </button>
          )}
          <button
            type="submit"
            autoFocus={!dialog.destructive && !dialog.field}
            disabled={!!dialog.field && !value.trim()}
            className={`min-h-[44px] rounded-[10px] px-4 text-sm font-semibold text-white disabled:opacity-50 ${
              dialog.destructive
                ? "bg-red-600 hover:bg-red-700"
                : "bg-accent hover:bg-accent-strong"
            }`}
          >
            {dialog.confirmLabel ?? "OK"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Affiche les questions de `lib/dialogs`, l'une après l'autre. */
export default function DialogHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog, () => null);
  return dialog && <DialogForm key={dialog.id} dialog={dialog} />;
}

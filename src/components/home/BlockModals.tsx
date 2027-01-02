"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import SelectMenu from "@/components/SelectMenu";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import {
  blockKey,
  blockTitle,
  HOME_BLOCKS,
  homeBlock,
  MAX_BLOCK_NAME,
  type HomeBlock,
} from "@/lib/homeBlocks";
import { getAccountsByUser } from "@/lib/mail/accountService";
import { currentUid } from "@/lib/mail/apiClient";

const INPUT =
  "min-h-[44px] w-full rounded-[9px] border bg-surface px-3 text-base font-normal text-ink sm:text-sm";
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold";

interface Choice {
  id: string;
  label: string;
  name: string;
}

/** Choix de la boîte suivie par un bloc, et de son nom. */
export function InboxBlockModal({
  block,
  blocks,
  onClose,
  onSave,
}: {
  /** Absent pour un nouveau bloc. */
  block?: HomeBlock;
  blocks: HomeBlock[];
  onClose: () => void;
  onSave: (block: HomeBlock) => void;
}) {
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [accountId, setAccountId] = useState(block?.accountId ?? "");
  /** Tant que le nom n'est pas saisi, il suit la boîte choisie. */
  const [typed, setTyped] = useState<string | null>(block ? blockTitle(block) : null);
  useUnsavedWork(true);

  // La liste est lue une fois, à l'ouverture.
  useEffect(() => {
    let active = true;
    const free = (id: string) =>
      id === block?.accountId ||
      !blocks.some((b) => blockKey(b) === blockKey(homeBlock("inbox", id)));
    Promise.resolve()
      .then(() => getAccountsByUser(currentUid()))
      .then(
        (accounts) => {
          if (!active) return;
          const list = [
            ...accounts.map((a) => ({
              id: a.id,
              label: a.displayName ? `${a.displayName} (${a.email})` : a.email,
              name: a.displayName || a.email,
            })),
            { id: "", label: "Toutes les boîtes", name: HOME_BLOCKS.inbox },
          ].filter((c) => free(c.id));
          setChoices(list);
          if (!block && list.length) setAccountId(list[0].id);
        },
        (error) => {
          console.error("Boîtes non chargées:", error);
          if (active) setFailed(true);
        }
      );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggested = choices?.find((c) => c.id === accountId)?.name ?? "";
  const name = typed ?? suggested;

  return (
    <Modal
      title={HOME_BLOCKS.inbox}
      width="sm:max-w-md"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button
            type="submit"
            form="inbox-block-form"
            disabled={!choices?.length}
            className={PRIMARY_BUTTON}
          >
            {block ? "Enregistrer" : "Ajouter"}
          </button>
        </>
      }
    >
      {choices?.length === 0 || failed ? (
        <p className="text-sm">
          {failed ? "Les boîtes n'ont pas pu être chargées." : "Toutes vos boîtes ont déjà leur bloc."}
        </p>
      ) : (
        <form
          id="inbox-block-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              ...homeBlock("inbox", accountId, name.trim() || suggested),
              hidden: block?.hidden ?? false,
            });
          }}
          className="flex flex-col gap-4"
        >
          <label className={LABEL}>
            Boîte
            <SelectMenu
              value={accountId}
              disabled={!choices}
              onChange={(e) => setAccountId(e.target.value)}
              className={INPUT}
              wrapClassName="w-full"
            >
              {(choices ?? [{ id: accountId, label: "Chargement…" }]).map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </SelectMenu>
          </label>
          <label className={LABEL}>
            Nom du bloc
            <input
              type="text"
              autoComplete="off"
              maxLength={MAX_BLOCK_NAME}
              value={name}
              onChange={(e) => setTyped(e.target.value)}
              className={INPUT}
            />
          </label>
        </form>
      )}
    </Modal>
  );
}

/** Masquer garde les réglages du bloc ; supprimer les oublie. */
export function RemoveBlockModal({
  title,
  onClose,
  onHide,
  onDelete,
}: {
  title: string;
  onClose: () => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  return (
    <Modal title={`Retirer « ${title} » ?`} width="sm:max-w-md" onClose={onClose} dismissable>
      <div className="flex flex-wrap justify-end gap-2 pt-3">
        <button type="button" onClick={onHide} className={`${SECONDARY_BUTTON} mr-auto`}>
          Masquer
        </button>
        <button type="button" autoFocus onClick={onClose} className={SECONDARY_BUTTON}>
          Annuler
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="min-h-[44px] rounded-[10px] bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700"
        >
          Supprimer
        </button>
      </div>
    </Modal>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Eye, Plus } from "lucide-react";
import { auth } from "@/config/firebase";
import { InboxBlockModal, RemoveBlockModal } from "@/components/home/BlockModals";
import HomeBlockPanel from "@/components/home/blocks";
import PortalMenu, { MenuItem } from "@/components/mail/PortalMenu";
import { PRIMARY_BUTTON } from "@/components/settings/ui";
import { useSettings } from "@/context/SettingsContext";
import {
  blockKey,
  blockTitle,
  HOME_BLOCK_TYPES,
  HOME_BLOCKS,
  homeBlock,
  moveBlock,
  toColumns,
  type HomeBlock,
} from "@/lib/homeBlocks";

export default function AppPage() {
  const router = useRouter();
  const { settings, ready, update } = useSettings();
  const [signedIn, setSignedIn] = useState(false);
  const [adding, setAdding] = useState(false);
  /** Réglages ouverts : un bloc de boîte, ou "new". */
  const [editing, setEditing] = useState<HomeBlock | "new" | null>(null);
  const [removing, setRemoving] = useState<HomeBlock | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        setSignedIn(!!user);
        if (!user) router.push("/login");
      }),
    [router]
  );

  const firstName = settings.profile.firstName.trim();
  const today = format(new Date(), "EEEE d MMMM", { locale: fr });
  const blocks = settings.general.homeBlocks;
  const visible = blocks.filter((b) => !b.hidden);
  const hidden = blocks.filter((b) => b.hidden);
  // Une boîte de réception peut toujours s'ajouter : il y en a une par compte.
  const addable = HOME_BLOCK_TYPES.filter(
    (type) => type === "inbox" || !blocks.some((b) => b.type === type)
  );
  const setBlocks = (homeBlocks: HomeBlock[]) => update("general", { homeBlocks });
  const replace = (block: HomeBlock, next: HomeBlock) =>
    setBlocks(blocks.map((b) => (blockKey(b) === blockKey(block) ? next : b)));

  const panel = (block: HomeBlock) => {
    const key = blockKey(block);
    const index = visible.indexOf(block);
    return (
      // Sur téléphone, les deux colonnes n'en font qu'une, dans l'ordre choisi.
      <div key={key} style={{ order: index }} className="min-w-0">
        <HomeBlockPanel
          block={block}
          actions={{
            onMoveUp: index > 0 ? () => setBlocks(moveBlock(blocks, key, -1)) : undefined,
            onMoveDown:
              index < visible.length - 1
                ? () => setBlocks(moveBlock(blocks, key, 1))
                : undefined,
            onEdit: block.type === "inbox" ? () => setEditing(block) : undefined,
            onRemove: () => setRemoving(block),
          }}
        />
      </div>
    );
  };

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-4 sm:p-8">
      <div className="flex min-h-[42px] flex-wrap items-center justify-between gap-3">
        <div className="on-bg min-w-0">
          <h1 className="break-words font-title text-[1.75rem] font-semibold first-letter:uppercase">
            {firstName ? `Bonjour, ${firstName}` : today}
          </h1>
          {firstName && <p className="text-sm first-letter:uppercase">{today}</p>}
        </div>
        {ready && (
          <button
            ref={addRef}
            type="button"
            aria-label="Ajouter un bloc"
            aria-haspopup="true"
            aria-expanded={adding}
            onClick={() => setAdding(true)}
            className={PRIMARY_BUTTON}
          >
            <Plus size={17} />
            <span>
              Ajouter<span className="hidden sm:inline"> un bloc</span>
            </span>
          </button>
        )}
        <PortalMenu
          open={adding}
          anchorRef={addRef}
          onClose={() => setAdding(false)}
          width={220}
        >
          {hidden.map((block) => (
            <MenuItem
              key={blockKey(block)}
              icon={<Eye size={16} />}
              onClick={() => {
                setAdding(false);
                replace(block, { ...block, hidden: false });
              }}
            >
              {blockTitle(block)}
            </MenuItem>
          ))}
          {hidden.length > 0 && <div className="my-1 border-t" />}
          {addable.map((type) => (
            <MenuItem
              key={type}
              icon={<Plus size={16} />}
              onClick={() => {
                setAdding(false);
                if (type === "inbox") setEditing("new");
                else setBlocks([...blocks, homeBlock(type)]);
              }}
            >
              {HOME_BLOCKS[type]}
            </MenuItem>
          ))}
        </PortalMenu>
      </div>

      {ready && signedIn && (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {toColumns(visible).map((column, side) => (
            <div
              key={side}
              className="contents min-w-0 flex-col gap-5 lg:flex lg:w-1/2"
            >
              {column.map(panel)}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <InboxBlockModal
          block={editing === "new" ? undefined : editing}
          blocks={blocks}
          onClose={() => setEditing(null)}
          onSave={(block) => {
            if (editing === "new") setBlocks([...blocks, block]);
            else replace(editing, block);
            setEditing(null);
          }}
        />
      )}
      {removing && (
        <RemoveBlockModal
          title={blockTitle(removing)}
          onClose={() => setRemoving(null)}
          onHide={() => {
            replace(removing, { ...removing, hidden: true });
            setRemoving(null);
          }}
          onDelete={() => {
            setBlocks(blocks.filter((b) => blockKey(b) !== blockKey(removing)));
            setRemoving(null);
          }}
        />
      )}
    </div>
  );
}

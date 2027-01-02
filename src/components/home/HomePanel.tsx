"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Ellipsis, Pencil, X } from "lucide-react";
import PortalMenu, { MenuItem } from "@/components/mail/PortalMenu";

export interface PanelActions {
  /** Absent pour le premier et pour le dernier bloc. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** Seulement pour un bloc qui a des réglages. */
  onEdit?: () => void;
  onRemove: () => void;
}

const ICON_BUTTON =
  "flex h-11 w-9 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink";

/** Cadre d'un bloc d'accueil : titre, lien vers la page et rangement. */
export default function HomePanel({
  title,
  link,
  href,
  actions,
  children,
}: {
  title: string;
  link: string;
  href: string;
  actions: PanelActions;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const act = (run?: () => void) => () => {
    setMenuOpen(false);
    run?.();
  };

  const hasMenu = actions.onMoveUp || actions.onMoveDown || actions.onEdit;

  return (
    <section aria-label={title} className="overflow-hidden rounded-[14px] bg-surface">
      <div className="flex min-h-[56px] items-center gap-2 border-b pl-5 pr-2">
        <h2 className="min-w-0 flex-1 truncate font-title text-lg font-semibold">{title}</h2>
        <Link
          href={href}
          aria-label={link}
          className="flex-none text-sm font-medium text-accent-text hover:underline"
        >
          <span className="sm:hidden">Ouvrir</span>
          <span className="hidden sm:inline">{link}</span>
        </Link>
        <div className="flex flex-none">
          {hasMenu && (
            <button
              ref={menuRef}
              type="button"
              aria-label={`Actions du bloc ${title}`}
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className={ICON_BUTTON}
            >
              <Ellipsis size={18} />
            </button>
          )}
          <button
            type="button"
            title="Retirer"
            aria-label={`Retirer le bloc ${title}`}
            onClick={actions.onRemove}
            className={ICON_BUTTON}
          >
            <X size={18} />
          </button>
        </div>
      </div>
      {children}
      <PortalMenu
        open={menuOpen}
        anchorRef={menuRef}
        onClose={() => setMenuOpen(false)}
        width={180}
      >
        <MenuItem
          icon={<ArrowUp size={16} />}
          disabled={!actions.onMoveUp}
          onClick={act(actions.onMoveUp)}
        >
          Avancer
        </MenuItem>
        <MenuItem
          icon={<ArrowDown size={16} />}
          disabled={!actions.onMoveDown}
          onClick={act(actions.onMoveDown)}
        >
          Reculer
        </MenuItem>
        {actions.onEdit && (
          <MenuItem icon={<Pencil size={16} />} onClick={act(actions.onEdit)}>
            Modifier
          </MenuItem>
        )}
      </PortalMenu>
    </section>
  );
}

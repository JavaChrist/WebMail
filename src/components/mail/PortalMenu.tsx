"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

interface PortalMenuProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}

/**
 * Menu déroulant rendu dans un PORTAL (document.body, position fixed) pour ne
 * jamais être coupé par un conteneur en overflow. Se ferme au clic extérieur,
 * sur Échap, au resize et quand la page défile derrière lui. S'ouvre vers le haut
 * s'il manque de place dessous, et défile lui-même s'il est trop long.
 */
export default function PortalMenu({
  open,
  anchorRef,
  onClose,
  width = 232,
  children,
}: PortalMenuProps) {
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const margin = 8;
    const below = window.innerHeight - rect.bottom - 4 - margin;
    const above = rect.top - 4 - margin;
    const upward = below < 340 && above > below;
    const maxHeight = Math.min(upward ? above : below, window.innerHeight * 0.7);
    let left = rect.right - width;
    if (left < margin) left = margin;
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - margin - width;
    }
    setPos({
      left,
      maxHeight,
      ...(upward
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  }, [open, anchorRef, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const close = () => onClose();
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, onClose]);

  if (!open || pos === null || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[190]" onClick={onClose} />
      <div
        ref={menuRef}
        style={{ ...pos, width }}
        className="fixed z-[200] overflow-y-auto overscroll-contain rounded-lg shadow-xl border py-1 text-sm bg-surface border-line text-ink"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </>,
    document.body
  );
}

export function MenuItem({
  onClick,
  disabled = false,
  danger = false,
  icon,
  title,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: React.ReactNode;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left disabled:opacity-40 disabled:cursor-not-allowed ${
        danger ? "text-red-500" : ""
      } ${
        disabled
          ? ""
          : "hover:bg-subtle"
      }`}
    >
      {icon}
      <span className="flex-1">{children}</span>
    </button>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 py-1.5 text-xs font-semibold opacity-60">{children}</div>
  );
}

export function MenuSeparator() {
  return (
    <div
      className="my-1 border-t border-line"
    />
  );
}

"use client";

import { useRef, useState } from "react";
import { ArrowDownAZ, ArrowUpZA, Download, Tag, Trash2, X } from "lucide-react";
import Checkbox from "@/components/mail/Checkbox";
import PortalMenu, { MenuItem } from "@/components/mail/PortalMenu";
import SelectMenu from "@/components/SelectMenu";
import {
  CONTACT_SORTS,
  initials,
  nameColor,
  type ContactEntry,
  type ContactSort,
} from "@/lib/contactBook";
import { contactCategories, type ContactCategory } from "@/types/contact";

/** En dessous, la liste se parcourt sans l'index alphabétique. */
const INDEX_FROM = 40;

const ACTION =
  "flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink";

const idsOf = (entry: ContactEntry) => entry.contacts.map((c) => c.id!);

/** Liste classée, une ligne par nom, avec sélection et actions groupées. */
export default function ContactList({
  title,
  entries,
  emptyText,
  sort,
  descending,
  onSort,
  openKey,
  onOpen,
  selected,
  onSelect,
  onCategorize,
  onExport,
  onDelete,
}: {
  title: string;
  entries: ContactEntry[];
  emptyText: string;
  sort: ContactSort;
  descending: boolean;
  onSort: (sort: ContactSort, descending: boolean) => void;
  openKey: string | null;
  onOpen: (key: string) => void;
  selected: Set<string>;
  onSelect: (ids: Set<string>) => void;
  onCategorize: (category: ContactCategory) => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const total = entries.reduce((sum, e) => sum + e.contacts.length, 0);
  const allChecked = total > 0 && selected.size === total;
  const isChecked = (entry: ContactEntry) => idsOf(entry).every((id) => selected.has(id));

  const toggle = (entry: ContactEntry) => {
    const next = new Set(selected);
    const checked = isChecked(entry);
    for (const id of idsOf(entry)) {
      if (checked) next.delete(id);
      else next.add(id);
    }
    onSelect(next);
  };

  const sections = new Map<string, ContactEntry[]>();
  for (const entry of entries) {
    const section = sections.get(entry.section);
    if (section) section.push(entry);
    else sections.set(entry.section, [entry]);
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-surface">
      <div className="flex min-h-[60px] flex-none items-center gap-3 border-b px-4">
        <Checkbox
          checked={allChecked}
          label={allChecked ? "Tout désélectionner" : "Tout sélectionner"}
          onToggle={() => onSelect(new Set(allChecked ? [] : entries.flatMap(idsOf)))}
        />
        {selected.size > 0 ? (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
            </span>
            <div className="-mr-2 flex">
              <button
                ref={menuRef}
                type="button"
                title="Classer"
                aria-label="Classer"
                aria-haspopup="true"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
                className={ACTION}
              >
                <Tag size={18} />
              </button>
              <button
                type="button"
                title="Exporter la sélection"
                aria-label="Exporter la sélection"
                onClick={onExport}
                className={ACTION}
              >
                <Download size={18} />
              </button>
              <button
                type="button"
                title="Supprimer la sélection"
                aria-label="Supprimer la sélection"
                onClick={onDelete}
                className={ACTION}
              >
                <Trash2 size={18} />
              </button>
              <button
                type="button"
                title="Annuler la sélection"
                aria-label="Annuler la sélection"
                onClick={() => onSelect(new Set())}
                className={ACTION}
              >
                <X size={18} />
              </button>
            </div>
            <PortalMenu
              open={menuOpen}
              anchorRef={menuRef}
              onClose={() => setMenuOpen(false)}
              width={190}
            >
              {Object.entries(contactCategories).map(([key, { label, color }]) => (
                <MenuItem
                  key={key}
                  icon={
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  }
                  onClick={() => {
                    setMenuOpen(false);
                    onCategorize(key as ContactCategory);
                  }}
                >
                  {label}
                </MenuItem>
              ))}
            </PortalMenu>
          </>
        ) : (
          <>
            <h1 className="min-w-0 flex-1 truncate font-title text-[1.2rem] font-semibold">
              {title}
            </h1>
            <span className="flex-none text-[13px] tabular-nums text-muted">{total}</span>
          </>
        )}
      </div>

      <div className="flex flex-none items-center gap-2 border-b px-4 py-2">
        <label className="flex min-w-0 flex-1 items-center gap-2.5 text-[13px] text-muted">
          <span className="flex-none">Classer par</span>
          <SelectMenu
            value={sort}
            onChange={(e) => onSort(e.target.value as ContactSort, false)}
            className="min-h-[40px] rounded-[9px] border bg-surface px-3 text-sm font-medium text-ink"
            wrapClassName="flex-1"
          >
            {Object.entries(CONTACT_SORTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectMenu>
        </label>
        <button
          type="button"
          onClick={() => onSort(sort, !descending)}
          title={descending ? "Revenir de A à Z" : "Inverser, de Z à A"}
          className="flex min-h-[40px] flex-none items-center gap-1.5 rounded-[9px] border px-3 text-sm font-medium hover:bg-subtle"
        >
          {descending ? <ArrowUpZA size={17} /> : <ArrowDownAZ size={17} />}
          {descending ? "Z à A" : "A à Z"}
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="px-6 py-14 text-center text-sm text-muted">{emptyText}</p>
      ) : (
        <div className="flex min-h-0 flex-1">
          <div ref={listRef} className="min-w-0 flex-1 overflow-y-auto pb-20 md:pb-2">
            {[...sections].map(([heading, section]) => (
              <section key={heading} data-section={heading} aria-label={heading}>
                <h2 className="sticky top-0 z-[1] flex justify-between gap-3 bg-subtle px-4 py-1 text-xs font-semibold text-accent-text">
                  <span className="truncate">{heading}</span>
                  <span className="font-normal tabular-nums text-muted">
                    {section.reduce((sum, e) => sum + e.contacts.length, 0)}
                  </span>
                </h2>
                <ul>
                  {section.map((entry) => {
                    const checked = isChecked(entry);
                    const open = entry.key === openKey;
                    const [first] = entry.contacts;
                    const count = entry.contacts.length;
                    const detail =
                      count > 1
                        ? `${count} adresses`
                        : [first.email, first.telephone, first.entreprise, first.ville].find(
                            (text) => text && text !== entry.name
                          );
                    return (
                      <li
                        key={entry.key}
                        className={`group relative flex items-center border-b [contain-intrinsic-size:auto_62px] [content-visibility:auto] ${
                          open || checked ? "bg-accent-soft" : "hover:bg-subtle"
                        }`}
                      >
                        {/* La case prend la place des initiales au survol. */}
                        <span className="relative ml-4 flex h-9 w-9 flex-none items-center justify-center">
                          <span
                            aria-hidden="true"
                            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white ${
                              checked
                                ? "invisible"
                                : "[@media(hover:hover)]:group-hover:invisible"
                            }`}
                            style={{ backgroundColor: nameColor(entry.name) }}
                          >
                            {initials(entry.name)}
                          </span>
                          <Checkbox
                            checked={checked}
                            label={`Sélectionner ${entry.name}`}
                            onToggle={() => toggle(entry)}
                            className={`absolute before:absolute before:-inset-3 ${
                              checked
                                ? ""
                                : "opacity-0 focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                            }`}
                          />
                        </span>
                        <button
                          type="button"
                          aria-current={open || undefined}
                          onClick={() => onOpen(entry.key)}
                          className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-[calc(var(--row-y)*0.6)] pl-3 pr-4 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">
                              {entry.name}
                            </span>
                            {detail && (
                              <span className="block truncate text-[13px] text-muted">
                                {detail}
                              </span>
                            )}
                          </span>
                          {first.categorie !== "other" && (
                            <span
                              className="flex-none rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                              style={{
                                backgroundColor: contactCategories[first.categorie]?.color,
                              }}
                            >
                              {contactCategories[first.categorie]?.label}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          {sort === "name" && entries.length >= INDEX_FROM && (
            <nav
              aria-label="Aller à une lettre"
              className="flex w-7 flex-none flex-col items-center justify-center overflow-hidden border-l py-1 pb-20 md:pb-1"
            >
              {[...sections.keys()].map((letter) => (
                <button
                  key={letter}
                  type="button"
                  aria-label={`Aller à ${letter}`}
                  onClick={() =>
                    listRef.current
                      ?.querySelector(`[data-section="${letter}"]`)
                      ?.scrollIntoView({ block: "start" })
                  }
                  className="flex max-h-[22px] min-h-0 w-full flex-1 items-center justify-center text-[11px] font-medium text-muted hover:text-accent-text"
                >
                  {letter}
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

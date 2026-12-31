"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { isSenderEntry } from "@/lib/mail/rules";
import type { SectionProps } from "./sections";
import { FIELD, LINK_BUTTON, PRIMARY_BUTTON, Row, Rows } from "./ui";

export const INVALID_SENDER = "Indiquez une adresse, ou un domaine comme @exemple.fr";

/** Liste d'adresses et de domaines à compléter. */
export default function SenderList({
  senders,
  onChange,
  icon: Icon,
  label,
  empty,
  showToast,
}: {
  senders: string[];
  onChange: (senders: string[]) => void;
  icon: LucideIcon;
  /** Nom du champ de saisie. */
  label: string;
  empty: string;
} & Pick<SectionProps, "showToast">) {
  const [value, setValue] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const entry = value.trim().toLowerCase();
    if (!isSenderEntry(entry)) return showToast(INVALID_SENDER, "error");
    onChange([...senders, entry]);
    setValue("");
  };

  return (
    <>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          type="text"
          inputMode="email"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="adresse@exemple.fr ou @exemple.fr"
          aria-label={label}
          className={`${FIELD} min-w-0 max-w-[420px] flex-[1_1_220px]`}
        />
        <button type="submit" disabled={!value.trim()} className={PRIMARY_BUTTON}>
          Ajouter
        </button>
      </form>
      {senders.length > 0 ? (
        <Rows>
          {senders.map((sender) => (
            <Row key={sender} icon={<Icon size={18} />} title={sender}>
              <button
                type="button"
                className={LINK_BUTTON}
                onClick={() => onChange(senders.filter((x) => x !== sender))}
              >
                Retirer
              </button>
            </Row>
          ))}
        </Rows>
      ) : (
        <p className="text-[13px] text-muted">{empty}</p>
      )}
    </>
  );
}

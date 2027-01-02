"use client";

import { useState } from "react";
import SelectMenu from "@/components/SelectMenu";
import { daysInMonth, readBirthday, writeBirthday } from "@/lib/birthdays";

const MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

/** Jour et mois, avec l'année si elle est connue. */
export default function BirthdayField({
  value = "",
  onChange,
  inputClass,
  className = "",
}: {
  value?: string;
  /** Reçoit "" tant que la date est vide ou incomplète. */
  onChange: (value: string) => void;
  inputClass: string;
  className?: string;
}) {
  const [parts, setParts] = useState(() => {
    const date = readBirthday(value);
    return {
      day: date ? String(date.day) : "",
      month: date ? String(date.month) : "",
      year: date?.year ? String(date.year) : "",
    };
  });
  const { day, month, year } = parts;
  // Une date commencée doit être complète : le formulaire le réclame.
  const started = !!(day || month || year);

  const change = (next: Partial<typeof parts>) => {
    const all = { ...parts, ...next };
    setParts(all);
    onChange(
      all.day && all.month
        ? writeBirthday({
            year: all.year ? Number(all.year) : null,
            month: Number(all.month),
            day: Number(all.day),
          })
        : ""
    );
  };

  return (
    <fieldset className={`min-w-0 ${className}`}>
      <legend className="mb-1.5 text-[13px] font-semibold">Anniversaire</legend>
      <div className="grid grid-cols-[1fr_1.7fr_1.2fr] gap-2">
        <input
          type="number"
          aria-label="Jour"
          placeholder="Jour"
          min={1}
          max={month ? daysInMonth(Number(month), year ? Number(year) : null) : 31}
          required={started}
          value={day}
          onChange={(e) => change({ day: e.target.value })}
          className={inputClass}
        />
        <SelectMenu
          aria-label="Mois"
          required={started}
          value={month}
          onChange={(e) => change({ month: e.target.value })}
          className={inputClass}
          wrapClassName="w-full"
        >
          <option value="">Mois</option>
          {MONTHS.map((label, i) => (
            <option key={label} value={i + 1}>
              {label}
            </option>
          ))}
        </SelectMenu>
        <input
          type="number"
          aria-label="Année, si elle est connue"
          placeholder="Année"
          min={1800}
          max={new Date().getFullYear()}
          value={year}
          onChange={(e) => change({ year: e.target.value })}
          className={inputClass}
        />
      </div>
    </fieldset>
  );
}

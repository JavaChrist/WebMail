import { ChevronRight, Info } from "lucide-react";
import SelectMenu from "@/components/SelectMenu";

/** Éléments communs aux rubriques des réglages. */

export const PRIMARY_BUTTON =
  "inline-flex min-h-[42px] items-center gap-2 self-start rounded-[9px] bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-50";
export const SECONDARY_BUTTON =
  "inline-flex min-h-[42px] cursor-pointer items-center gap-2 self-start rounded-[9px] border px-4 text-sm font-semibold hover:bg-subtle disabled:opacity-50";
export const LINK_BUTTON =
  "min-h-[38px] rounded-lg px-2.5 text-[13px] font-medium text-accent-text hover:bg-subtle disabled:opacity-50";
export const FIELD =
  "min-h-[42px] rounded-[9px] border bg-surface px-3 text-sm font-normal text-ink";

export function Card({
  title,
  description,
  open = false,
  children,
}: {
  title: string;
  description: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group/card rounded-[14px] bg-surface">
      <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-4 rounded-[14px] px-5 py-3.5 [&::-webkit-details-marker]:hidden">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{description}</p>
        </div>
        <ChevronRight
          size={19}
          className="flex-none text-muted transition-transform group-open/card:rotate-90"
        />
      </summary>
      <div className="flex flex-col gap-6 border-t px-5 pb-6 pt-5">{children}</div>
    </details>
  );
}

export function Group({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className="contents">
        <span className="text-sm font-semibold">{title}</span>
      </legend>
      {hint && <p className="-mt-1.5 text-[13px] text-muted">{hint}</p>}
      {children}
    </fieldset>
  );
}

type Choice<T> = { value: T; label: string };

export function Radios<T extends string>({
  title,
  hint,
  value,
  choices,
  onChange,
}: {
  title: string;
  hint?: string;
  value: T;
  choices: Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <Group title={title} hint={hint}>
      <div className="flex flex-col">
        {choices.map((c) => (
          <label
            key={c.value}
            className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm"
          >
            <input
              type="radio"
              name={title}
              checked={c.value === value}
              onChange={() => onChange(c.value)}
              className="h-[18px] w-[18px] flex-none"
            />
            {c.label}
          </label>
        ))}
      </div>
    </Group>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-[38px] cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-[18px] w-[18px] flex-none"
      />
      {label}
    </label>
  );
}

export function Select<T extends string | number>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex max-w-[320px] flex-[1_1_200px] flex-col gap-1.5 text-sm font-semibold">
      {label}
      <SelectMenu
        value={String(value)}
        onChange={(e) => {
          const choice = choices.find((c) => String(c.value) === e.target.value);
          if (choice) onChange(choice.value);
        }}
        className={FIELD}
      >
        {choices.map((c) => (
          <option key={String(c.value)} value={String(c.value)}>
            {c.label}
          </option>
        ))}
      </SelectMenu>
    </label>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-[10px] bg-accent-soft px-4 py-3 text-sm leading-normal">
      <Info size={18} className="mt-0.5 flex-none text-accent-text" />
      <span>{children}</span>
    </div>
  );
}

export function Rows({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-line rounded-xl border">{children}</div>;
}

export function Row({
  icon,
  title,
  detail,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  detail?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 pl-4 pr-2.5">
      {icon}
      <div className="min-w-0 flex-[1_1_180px] text-sm">
        <div className="break-words font-medium">{title}</div>
        {detail && <div className="break-words text-[13px] text-muted">{detail}</div>}
      </div>
      {children}
    </div>
  );
}

export function AccountDot({ color }: { color?: string }) {
  return (
    <span
      className="h-[11px] w-[11px] flex-none rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

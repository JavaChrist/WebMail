import { Check } from "lucide-react";

/** Case de sélection d'une ligne de liste. */
export default function Checkbox({
  checked,
  label,
  onToggle,
  className = "",
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`flex h-[18px] w-[18px] flex-none items-center justify-center rounded border ${
        checked ? "border-accent bg-accent text-white" : "border-muted"
      } ${className}`}
    >
      {checked && <Check size={13} />}
    </button>
  );
}

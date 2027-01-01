import { Copy } from "lucide-react";
import type { SectionProps } from "./sections";
import { SECONDARY_BUTTON } from "./ui";

/** Texte à recopier ailleurs, avec son bouton. */
export default function CopyField({
  value,
  label,
  showToast,
}: { value: string; label: string } & Pick<SectionProps, "showToast">) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} : copie faite`);
    } catch {
      showToast("Copie impossible : sélectionnez le texte", "error");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 select-all break-all rounded-[9px] bg-subtle px-3 py-2.5 text-sm">
        {value}
      </code>
      <button type="button" onClick={copy} className={SECONDARY_BUTTON}>
        <Copy size={17} />
        Copier
      </button>
    </div>
  );
}

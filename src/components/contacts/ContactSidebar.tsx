import {
  Bot,
  Briefcase,
  Download,
  Heart,
  Sparkles,
  Tag,
  Upload,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import IconTile from "@/components/settings/IconTile";
import { inView, type ContactView } from "@/lib/contactBook";
import { contactCategories, type Contact, type ContactCategory } from "@/types/contact";

const MAIN_VIEWS = [
  { view: "people", label: "Personnes", icon: UserRound, color: "#1D64C8" },
  { view: "automatic", label: "Automatiques", icon: Bot, color: "#7C3AED" },
  { view: "all", label: "Tous les contacts", icon: Users, color: "#A16207" },
] as const;

const CATEGORY_ICONS = {
  personal: UserRound,
  professional: Briefcase,
  family: Heart,
  other: Tag,
};

export const viewLabel = (view: ContactView): string =>
  MAIN_VIEWS.find((v) => v.view === view)?.label ??
  contactCategories[view as ContactCategory].label;

const LINE =
  "flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm";

/** Colonne de gauche : création, vues, catégories, import et export. */
export default function ContactSidebar({
  contacts,
  view,
  onView,
  onCreate,
  onCleanup,
  onImport,
  onExport,
}: {
  contacts: Contact[];
  /** `null` pendant une recherche, qui porte sur tous les contacts. */
  view: ContactView | null;
  onView: (view: ContactView) => void;
  onCreate: () => void;
  onCleanup: () => void;
  onImport: (file: File) => void;
  onExport: () => void;
}) {
  const item = (target: ContactView, icon: React.ReactNode) => {
    const selected = view === target;
    return (
      <button
        key={target}
        type="button"
        aria-current={selected || undefined}
        onClick={() => onView(target)}
        className={`${LINE} ${
          selected ? "bg-accent-soft font-semibold text-accent-text" : "hover:bg-subtle"
        }`}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{viewLabel(target)}</span>
        <span className={`text-xs tabular-nums ${selected ? "" : "text-muted"}`}>
          {contacts.filter((c) => inView(c, target)).length}
        </span>
      </button>
    );
  };

  return (
    <aside className="flex h-full w-[260px] flex-none flex-col border-r bg-surface md:w-[244px]">
      <div className="p-3 pt-4">
        <button
          type="button"
          onClick={onCreate}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong"
        >
          <UserPlus size={18} />
          Nouveau contact
        </button>
      </div>

      <nav aria-label="Vues des contacts" className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {MAIN_VIEWS.map(({ view: target, icon, color }) =>
          item(target, <IconTile icon={icon} color={color} />)
        )}
        <h2 className="px-3 pb-1 pt-5 text-xs font-semibold text-muted">Catégories</h2>
        {(Object.keys(contactCategories) as ContactCategory[]).map((key) =>
          item(key, <IconTile icon={CATEGORY_ICONS[key]} color={contactCategories[key].color} />)
        )}
      </nav>

      <div className="flex-none border-t p-2">
        <button
          type="button"
          onClick={onCleanup}
          className={`${LINE} font-semibold text-accent-text hover:bg-subtle`}
        >
          <Sparkles size={16} className="flex-none" />
          Faire le ménage
        </button>
        <label
          className={`${LINE} cursor-pointer text-muted focus-within:ring-2 focus-within:ring-accent-text hover:bg-subtle`}
        >
          <Upload size={16} className="flex-none" />
          Importer un fichier .vcf
          <input
            type="file"
            accept=".vcf"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onImport(file);
            }}
          />
        </label>
        <button type="button" onClick={onExport} className={`${LINE} text-muted hover:bg-subtle`}>
          <Download size={16} className="flex-none" />
          Exporter tout le carnet
        </button>
      </div>
    </aside>
  );
}

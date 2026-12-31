"use client";

import { useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Palette,
  RemoveFormatting,
  Trash2,
  Underline,
} from "lucide-react";
import type { RichText } from "@/hooks/mail/useRichText";
import { FONTS, FONT_SIZES } from "@/lib/settings";
import SelectMenu from "@/components/SelectMenu";
import { askText } from "@/lib/dialogs";

const BUTTON =
  "flex h-9 w-9 flex-none items-center justify-center rounded-lg hover:bg-subtle";
const SELECT = "h-9 rounded-lg bg-transparent px-1.5 text-[13px] hover:bg-subtle";

/** Largeur, remplacement et retrait de l'image choisie dans le texte. */
function ImageTools({ rich, image }: { rich: RichText; image: HTMLImageElement }) {
  const [width, setWidth] = useState(() => image.width || image.naturalWidth || 100);
  const fileRef = useRef<HTMLInputElement>(null);
  const resize = (value: number) => {
    setWidth(value);
    image.width = value;
    image.removeAttribute("height");
    image.style.width = "";
    image.style.height = "auto";
    image.style.maxWidth = "100%";
    rich.changed();
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-accent-soft px-4 py-1.5 text-[13px]">
      <label className="flex items-center gap-2 font-medium">
        Largeur de l&apos;image
        <input
          type="range"
          min={16}
          max={600}
          value={width}
          onChange={(e) => resize(Number(e.target.value))}
          className="w-[130px]"
        />
        <span className="w-12 text-muted">{width} px</span>
      </label>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="min-h-[36px] rounded-lg px-2 font-semibold text-accent-text hover:bg-surface"
      >
        Remplacer
      </button>
      <button
        type="button"
        onClick={() => {
          image.remove();
          rich.setImage(null);
          rich.changed();
        }}
        className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 hover:bg-surface"
      >
        <Trash2 size={15} />
        Retirer
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) rich.insertImage(file, image);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Barre de mise en forme commune aux messages, signatures et modèles. */
export default function RichToolbar({
  rich,
  formatting = true,
  start,
  below,
  children,
}: {
  rich: RichText;
  /** Faux pour un message en texte brut : seuls les `children` restent. */
  formatting?: boolean;
  /** Premier outil, visible sans faire défiler la barre sur téléphone. */
  start?: React.ReactNode;
  /** Bandeau collé sous la barre. */
  below?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const colorRef = useRef<HTMLInputElement>(null);
  const { exec, image } = rich;

  const tool = (title: string, icon: React.ReactNode, onClick: () => void) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={BUTTON}
    >
      {icon}
    </button>
  );
  const divider = <span className="mx-1 h-5 w-px flex-none bg-line" />;

  return (
    <div className="sticky top-0 z-10 flex-none bg-surface">
      <div
        role="toolbar"
        aria-label="Mise en forme"
        className="flex items-center gap-0.5 overflow-x-auto border-b px-2 py-1 sm:flex-wrap sm:px-4"
      >
        {start}
        {formatting && (
          <>
            {start && divider}
            {tool("Gras", <Bold size={17} />, () => exec("bold"))}
            {tool("Italique", <Italic size={17} />, () => exec("italic"))}
            {tool("Souligné", <Underline size={17} />, () => exec("underline"))}
            <SelectMenu
              aria-label="Police"
              title="Police"
              value=""
              onChange={(e) => exec("fontName", e.target.value)}
              className={SELECT}
              wrapClassName="w-[104px] flex-none"
            >
              <option value="" disabled>
                Police
              </option>
              {FONTS.filter(Boolean).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </SelectMenu>
            <SelectMenu
              aria-label="Taille du texte"
              title="Taille du texte"
              value=""
              onChange={(e) => exec("fontSize", e.target.value)}
              className={SELECT}
              wrapClassName="w-[104px] flex-none"
            >
              <option value="" disabled>
                Taille
              </option>
              {FONT_SIZES.filter(Boolean).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectMenu>
            {tool("Couleur du texte", <Palette size={17} />, () => colorRef.current?.click())}
            <input
              ref={colorRef}
              type="color"
              tabIndex={-1}
              aria-hidden="true"
              defaultValue="#c2410c"
              onChange={(e) => exec("foreColor", e.target.value)}
              className="h-0 w-0 opacity-0"
            />
            {divider}
            {tool("Aligner à gauche", <AlignLeft size={17} />, () => exec("justifyLeft"))}
            {tool("Centrer", <AlignCenter size={17} />, () => exec("justifyCenter"))}
            {tool("Aligner à droite", <AlignRight size={17} />, () => exec("justifyRight"))}
            {tool("Liste à puces", <List size={17} />, () => exec("insertUnorderedList"))}
            {tool("Liste numérotée", <ListOrdered size={17} />, () =>
              exec("insertOrderedList")
            )}
            {divider}
            {tool("Insérer un lien", <Link2 size={17} />, async () => {
              const url = await askText({
                title: "Insérer un lien",
                field: { label: "Adresse du lien", value: "https://" },
                confirmLabel: "Insérer",
              });
              // Une fois la fenêtre fermée : elle rend d'abord le curseur au bouton.
              if (url) setTimeout(() => exec("createLink", url), 50);
            })}
            {tool("Insérer une image", <ImageIcon size={17} />, () => fileRef.current?.click())}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) rich.insertImage(file);
                e.target.value = "";
              }}
            />
            {tool("Effacer la mise en forme", <RemoveFormatting size={17} />, () =>
              exec("removeFormat")
            )}
            {children && divider}
          </>
        )}
        {children}
      </div>
      {below}
      {image?.isConnected && formatting && (
        <ImageTools key={image.src.slice(-60)} rich={rich} image={image} />
      )}
    </div>
  );
}

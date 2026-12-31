import type { LucideIcon } from "lucide-react";

/** Icône blanche sur une tuile de couleur, repère de chaque rubrique. */
export default function IconTile({
  icon: Icon,
  color,
  large = false,
}: {
  icon: LucideIcon;
  color: string;
  large?: boolean;
}) {
  return (
    <span
      className={`flex flex-none items-center justify-center text-white ${
        large ? "h-12 w-12 rounded-[14px]" : "h-[30px] w-[30px] rounded-[9px]"
      }`}
      style={{ backgroundColor: color }}
    >
      <Icon size={large ? 24 : 17} strokeWidth={1.9} />
    </span>
  );
}

import { ChevronDown } from "lucide-react";

type Props = React.ComponentPropsWithoutRef<"select"> & {
  /** Place dans la page (largeur, marge, flex) ; `className` règle l'aspect. */
  wrapClassName?: string;
};

/**
 * Menu déroulant de l'application. Le chevron du navigateur colle au bord et ne
 * se déplace pas : il est remplacé par le nôtre, à 12 px. À utiliser partout à
 * la place de `<select>`.
 */
export default function SelectMenu({ className = "", wrapClassName = "", ...props }: Props) {
  return (
    <span className={`relative inline-flex min-w-0 items-center ${wrapClassName}`}>
      <select
        {...props}
        className={`w-full min-w-0 cursor-pointer appearance-none text-ellipsis !pr-10 [&>option]:bg-surface ${className}`}
      />
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute right-3 text-muted"
      />
    </span>
  );
}

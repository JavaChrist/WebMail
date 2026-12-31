import { CircleAlert } from "lucide-react";

/** Notification passagère, à la couleur de l'application ; les erreurs s'en
    distinguent par leur fond clair, leur bord rouge et leur icône. */
export default function Toast({
  message,
  error = false,
  className = "",
}: {
  message: string;
  error?: boolean;
  className?: string;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={`flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg ${
        error
          ? "border-2 border-red-600 bg-surface text-ink"
          : "bg-accent text-white"
      } ${className}`}
    >
      {error && (
        <CircleAlert size={18} aria-hidden="true" className="flex-none text-red-600" />
      )}
      {message}
    </div>
  );
}

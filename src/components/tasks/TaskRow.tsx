import { format, isSameYear, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { Check } from "lucide-react";
import { TASK_PRIORITIES, type Task } from "@/lib/tasks";

/** Rond à cocher, à la couleur de la priorité. */
export function DoneButton({ task, onToggle }: { task: Task; onToggle: () => void }) {
  const label = task.done
    ? `Remettre « ${task.title} » à faire`
    : `Marquer « ${task.title} » comme terminée`;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.done}
      aria-label={label}
      onClick={onToggle}
      className="group/done flex h-11 w-11 flex-none items-center justify-center"
    >
      <span
        className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
          task.done ? "border-accent bg-accent text-white" : "border-muted text-muted"
        }`}
        style={
          task.done ? undefined : { borderColor: TASK_PRIORITIES[task.priority].color || undefined }
        }
      >
        <Check
          size={13}
          strokeWidth={3}
          className={
            task.done ? "" : "opacity-0 [@media(hover:hover)]:group-hover/done:opacity-100"
          }
        />
      </span>
    </button>
  );
}

export function dueLabel(due: string, long = false): string {
  const date = parseISO(due);
  return format(
    date,
    (long ? "EEEE d MMMM" : "d MMM") + (isSameYear(date, new Date()) ? "" : " yyyy"),
    { locale: fr }
  );
}

/** Ligne d'une tâche, dans la page Tâches et sur l'accueil. */
export default function TaskRow({
  task,
  today,
  listName,
  open = false,
  onOpen,
  onToggle,
}: {
  task: Task;
  today: string;
  /** Affiché quand la vue mélange plusieurs listes. */
  listName?: string;
  open?: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const late = !task.done && !!task.due && task.due < today;
  return (
    <li className={`flex items-center border-b pl-1.5 ${open ? "bg-accent-soft" : "hover:bg-subtle"}`}>
      <DoneButton task={task} onToggle={onToggle} />
      <button
        type="button"
        aria-current={open || undefined}
        onClick={onOpen}
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-[calc(var(--row-y)*0.6)] pl-1 pr-4 text-left text-sm"
      >
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate ${task.done ? "text-muted line-through" : "font-medium"}`}
          >
            {task.title}
          </span>
          {listName && <span className="block truncate text-[13px] text-muted">{listName}</span>}
        </span>
        {task.due && (
          <span
            className={`flex-none text-[13px] ${
              late ? "font-semibold text-red-700 dark:text-red-400" : "text-muted"
            }`}
          >
            {task.due === today ? "Aujourd'hui" : dueLabel(task.due)}
          </span>
        )}
      </button>
    </li>
  );
}

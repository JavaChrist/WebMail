import {
  ArrowLeft,
  CalendarDays,
  CircleCheck,
  Flag,
  List,
  Pencil,
  RotateCcw,
  StickyNote,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { TASK_PRIORITIES, type Task } from "@/lib/tasks";
import { dueLabel } from "./TaskRow";

/** Tâche ouverte, à droite de la liste ou à sa place sur téléphone. */
export default function TaskDetail({
  task,
  listName,
  onBack,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  listName: string;
  onBack: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const line = (Icon: LucideIcon, label: string, value: string) =>
    value && (
      <div className="flex min-h-[56px] items-start gap-3.5 border-b py-2.5 last:border-b-0">
        <Icon size={18} aria-hidden="true" className="mt-2 flex-none text-muted" />
        <div className="min-w-0 flex-1">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="whitespace-pre-wrap break-words text-sm first-letter:uppercase">
            {value}
          </dd>
        </div>
      </div>
    );

  return (
    <div className="h-full w-full overflow-y-auto bg-surface pb-8">
      <div className="flex h-[60px] items-center border-b px-2 lg:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour à la liste"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
        >
          <ArrowLeft size={20} />
        </button>
      </div>
      <div className="mx-auto max-w-[680px] px-5 pt-6 md:px-8">
        <h2
          className={`break-words font-title text-[1.5rem] font-semibold leading-tight ${
            task.done ? "text-muted line-through" : ""
          }`}
        >
          {task.title}
        </h2>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggle}
            className={task.done ? SECONDARY_BUTTON : PRIMARY_BUTTON}
          >
            {task.done ? <RotateCcw size={17} /> : <CircleCheck size={17} />}
            {task.done ? "Remettre à faire" : "Terminer"}
          </button>
          <button type="button" onClick={onEdit} className={SECONDARY_BUTTON}>
            <Pencil size={17} />
            Modifier
          </button>
          <button type="button" onClick={onDelete} className={SECONDARY_BUTTON}>
            <Trash2 size={17} />
            Supprimer
          </button>
        </div>
        <dl className="mt-5 border-t">
          {line(CalendarDays, "Échéance", task.due && dueLabel(task.due, true))}
          {line(
            Flag,
            "Priorité",
            task.priority === "none" ? "" : TASK_PRIORITIES[task.priority].label
          )}
          {line(List, "Liste", listName)}
          {line(StickyNote, "Notes", task.notes)}
        </dl>
      </div>
    </div>
  );
}

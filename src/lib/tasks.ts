import { addDays, format } from "date-fns";

/** Tâches et listes, enregistrées par /api/tasks. */
export const TASK_PRIORITIES = {
  high: { label: "Haute", color: "#DC2626" },
  medium: { label: "Moyenne", color: "#CA8A04" },
  low: { label: "Basse", color: "#16A34A" },
  none: { label: "Aucune", color: "" },
} as const;
export type TaskPriority = keyof typeof TASK_PRIORITIES;

export interface Task {
  id: string;
  title: string;
  notes: string;
  /** Jour d'échéance (`2027-01-31`), sans heure ni fuseau ; "" si aucun. */
  due: string;
  priority: TaskPriority;
  /** "" : la liste de départ, toujours présente. */
  listId: string;
  done: boolean;
  /** Instants en millisecondes. */
  doneAt: number;
  createdAt: number;
}
export type TaskInput = Omit<Task, "id" | "doneAt" | "createdAt"> & { id?: string };

export interface TaskList {
  id: string;
  name: string;
}

export const DEFAULT_LIST: TaskList = { id: "", name: "Tâches" };
export const MAX_TASKS = 3000;
export const MAX_LISTS = 50;

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** Jour réel au format `2027-01-31`, ou "". */
function readDay(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return !isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : "";
}

/** Contrôle une tâche reçue du navigateur. */
export function readTask(value: unknown): Omit<TaskInput, "id"> | string {
  if (!value || typeof value !== "object") return "Contenu invalide";
  const v = value as Record<string, unknown>;
  const title = text(v.title, 300);
  if (!title) return "Un titre est requis";
  return {
    title,
    notes: text(v.notes, 10_000),
    due: readDay(v.due),
    priority:
      typeof v.priority === "string" && Object.hasOwn(TASK_PRIORITIES, v.priority)
        ? (v.priority as TaskPriority)
        : "none",
    listId: text(v.listId, 200),
    done: v.done === true,
  };
}

export const readListName = (value: unknown) => text(value, 80);

/** Vues toutes listes confondues ; une liste se désigne par `list:<id>`. */
export type TaskView = "today" | "upcoming" | "all" | "done" | `list:${string}`;

export const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

export function inTaskView(task: Task, view: TaskView, today: string): boolean {
  if (view.startsWith("list:")) return task.listId === view.slice(5);
  if (view === "done") return task.done;
  if (task.done) return false;
  if (view === "today") return !!task.due && task.due <= today;
  if (view === "upcoming") return task.due > today;
  return true;
}

export const matchesTask = (task: Task, search: string) => {
  const plain = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return plain(`${task.title} ${task.notes}`).includes(plain(search.trim()));
};

const RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2, none: 3 };

/** À faire par échéance puis priorité ; terminées, la plus récente d'abord. */
export function compareTasks(a: Task, b: Task): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.done) return b.doneAt - a.doneAt;
  return (
    (a.due || "9999").localeCompare(b.due || "9999") ||
    RANK[a.priority] - RANK[b.priority] ||
    a.createdAt - b.createdAt
  );
}

export interface TaskGroup {
  label: string;
  tasks: Task[];
}

/** Tâches triées et rangées par échéance, groupes vides retirés. */
export function groupTasks(tasks: Task[], now: Date): TaskGroup[] {
  const today = dayKey(now);
  const tomorrow = dayKey(addDays(now, 1));
  const week = dayKey(addDays(now, 7));
  const labelOf = ({ done, due }: Task) => {
    if (done) return "Terminées";
    if (!due) return "Sans échéance";
    if (due < today) return "En retard";
    if (due === today) return "Aujourd'hui";
    if (due === tomorrow) return "Demain";
    return due <= week ? "7 prochains jours" : "Plus tard";
  };
  const groups: TaskGroup[] = [];
  for (const task of [...tasks].sort(compareTasks)) {
    const label = labelOf(task);
    const last = groups.at(-1);
    if (last?.label === label) last.tasks.push(task);
    else groups.push({ label, tasks: [task] });
  }
  return groups;
}

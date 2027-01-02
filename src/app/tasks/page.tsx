"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, PanelLeft, Plus, Search, Trash2, X } from "lucide-react";
import { auth } from "@/config/firebase";
import TaskDetail from "@/components/tasks/TaskDetail";
import TaskModal from "@/components/tasks/TaskModal";
import TaskRow from "@/components/tasks/TaskRow";
import TaskSidebar, { taskViewLabel } from "@/components/tasks/TaskSidebar";
import Toast from "@/components/Toast";
import { useShortcuts } from "@/hooks/useShortcuts";
import { askConfirm, askText } from "@/lib/dialogs";
import {
  dayKey,
  DEFAULT_LIST,
  groupTasks,
  inTaskView,
  matchesTask,
  type Task,
  type TaskInput,
  type TaskList,
  type TaskView,
} from "@/lib/tasks";
import { loadTasks, removeList, removeTasks, saveList, saveTask } from "@/lib/tasksClient";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Une erreur est survenue";

function TasksPage() {
  const router = useRouter();
  const linked = useSearchParams().get("tache");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<TaskView>("all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(linked);
  const [editing, setEditing] = useState<TaskInput | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const notify = useCallback((message: string, error = false) => {
    clearTimeout(toastTimer.current);
    setToast({ message, error });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const reload = useCallback(async () => {
    try {
      const loaded = await loadTasks();
      setTasks(loaded.tasks);
      setLists(loaded.lists);
    } catch (error) {
      console.error("Erreur lors du chargement des tâches:", error);
      notify("Les tâches n'ont pas pu être chargées", true);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(
    () =>
      auth.onAuthStateChanged((user) => {
        if (user) reload();
        else router.push("/login");
      }),
    [router, reload]
  );

  const now = new Date();
  const today = dayKey(now);
  const searching = search.trim() !== "";
  const shown = useMemo(
    () => tasks.filter((t) => (searching ? matchesTask(t, search) : inTaskView(t, view, today))),
    [tasks, searching, search, view, today]
  );
  const groups = groupTasks(shown, now);
  // Reste ouverte si une modification la fait sortir de la vue.
  const openTask = tasks.find((t) => t.id === openId) ?? null;
  const listName = (id: string) => [DEFAULT_LIST, ...lists].find((l) => l.id === id)?.name ?? "";
  const mixed = searching || !view.startsWith("list:");

  const show = (next: TaskView) => {
    setView(next);
    setSearch("");
    setOpenId(null);
    setDrawerOpen(false);
  };

  /** Nouvelle tâche, préremplie selon la vue affichée. */
  const draft = (title = ""): TaskInput => ({
    title,
    notes: "",
    due: !searching && view === "today" ? today : "",
    priority: "none",
    listId: !searching && view.startsWith("list:") ? view.slice(5) : "",
    done: false,
  });

  const put = (saved: Task) =>
    setTasks((prev) => [...prev.filter((t) => t.id !== saved.id), saved]);

  const save = async (input: TaskInput): Promise<boolean> => {
    try {
      const saved = await saveTask(input);
      put(saved);
      if (!input.id && !inTaskView(saved, view, today)) setView(`list:${saved.listId}`);
      if (!input.id) setSearch("");
      setEditing(null);
      notify(input.id ? "Tâche mise à jour" : "Tâche créée");
      return true;
    } catch (error) {
      notify(messageOf(error), true);
      return false;
    }
  };

  const toggle = async (task: Task) => {
    const next = { ...task, done: !task.done, doneAt: task.done ? 0 : Date.now() };
    put(next);
    try {
      await saveTask(next);
    } catch (error) {
      put(task);
      notify(messageOf(error), true);
    }
  };

  const remove = async (targets: Task[], title: string) => {
    if (!(await askConfirm({ title, confirmLabel: "Supprimer", destructive: true }))) return;
    const ids = new Set(targets.map((t) => t.id));
    try {
      await removeTasks([...ids]);
      setTasks((prev) => prev.filter((t) => !ids.has(t.id)));
      notify(ids.size > 1 ? `${ids.size} tâches supprimées` : "Tâche supprimée");
    } catch (error) {
      notify(messageOf(error), true);
      reload();
    }
  };

  const editList = async (list?: TaskList) => {
    setDrawerOpen(false);
    const name = await askText({
      title: list ? "Renommer la liste" : "Nouvelle liste",
      confirmLabel: list ? "Renommer" : "Créer",
      field: { label: "Nom", value: list?.name ?? "" },
    });
    if (!name) return;
    try {
      const saved = await saveList({ id: list?.id, name });
      setLists((prev) =>
        [...prev.filter((l) => l.id !== saved.id), saved].sort((a, b) =>
          a.name.localeCompare(b.name, "fr")
        )
      );
      if (!list) show(`list:${saved.id}`);
    } catch (error) {
      notify(messageOf(error), true);
    }
  };

  const deleteList = async (list: TaskList) => {
    setDrawerOpen(false);
    const count = tasks.filter((t) => t.listId === list.id).length;
    const confirmed = await askConfirm({
      title: `Supprimer « ${list.name} » ?`,
      message: count
        ? `Avec ${count > 1 ? `ses ${count} tâches` : "sa tâche"}.`
        : undefined,
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await removeList(list.id);
      setLists((prev) => prev.filter((l) => l.id !== list.id));
      setTasks((prev) => prev.filter((t) => t.listId !== list.id));
      if (view === `list:${list.id}`) show("all");
      notify("Liste supprimée");
    } catch (error) {
      notify(messageOf(error), true);
      reload();
    }
  };

  const create = () => {
    setDrawerOpen(false);
    setEditing(draft());
  };

  useShortcuts({ taskNew: loading ? undefined : create });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-t-2 border-accent-text" />
      </div>
    );
  }

  const finished = shown.filter((t) => t.done);

  return (
    <div className="relative flex h-full w-full overflow-hidden text-ink">
      {drawerOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      {/* Vues : colonne sur ordinateur, tiroir sur téléphone. */}
      <div
        className={`absolute inset-y-0 left-0 z-30 transition-transform md:visible md:relative md:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <TaskSidebar
          tasks={tasks}
          lists={lists}
          view={searching ? null : view}
          today={today}
          onView={show}
          onCreate={create}
          onCreateList={() => editList()}
          onRenameList={editList}
          onDeleteList={deleteList}
        />
      </div>

      {/* Sur un écran étroit, la tâche ouverte prend la place de la liste. */}
      <div
        className={`min-w-0 flex-1 flex-col bg-surface lg:w-[400px] lg:flex-none 2xl:w-[500px] lg:border-r ${
          openTask ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="flex min-h-[60px] flex-none items-center gap-1 border-b px-2 py-2 md:px-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Afficher les vues et les listes"
            className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle md:hidden"
          >
            <PanelLeft size={20} />
          </button>
          <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-[10px] bg-subtle px-3.5 text-muted focus-within:ring-2 focus-within:ring-accent-text">
            <Search size={18} className="flex-none" />
            <input
              type="text"
              data-search
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOpenId(null);
              }}
              aria-label="Rechercher dans toutes les tâches"
              placeholder="Rechercher dans toutes les tâches"
              className="min-w-0 flex-1 text-ellipsis bg-transparent text-base text-ink placeholder-muted outline-none sm:text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setSearch("")}
                className="flex-none hover:text-ink"
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>

        <div className="flex min-h-[60px] flex-none items-center gap-3 border-b px-4">
          <h1 className="min-w-0 flex-1 truncate font-title text-[1.2rem] font-semibold">
            {searching ? "Résultats" : taskViewLabel(view, lists)}
          </h1>
          <span className="flex-none text-[13px] tabular-nums text-muted">
            {shown.length - (view === "done" || searching ? 0 : finished.length)}
          </span>
        </div>

        {!searching && view !== "done" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const title = quickTitle.trim();
              if (!title) return;
              setQuickTitle("");
              if (!(await save(draft(title)))) setQuickTitle(title);
            }}
            className="flex flex-none items-center gap-2 border-b px-4 focus-within:bg-subtle"
          >
            <Plus size={18} aria-hidden="true" className="flex-none text-muted" />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              maxLength={300}
              enterKeyHint="done"
              aria-label="Ajouter une tâche"
              placeholder="Ajouter une tâche"
              className="min-h-[48px] min-w-0 flex-1 bg-transparent text-base placeholder-muted outline-none sm:text-sm"
            />
          </form>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pb-20 md:pb-2">
          {groups.length === 0 && (
            <p className="px-6 py-14 text-center text-sm text-muted">
              {searching
                ? "Aucune tâche ne correspond à cette recherche."
                : view === "done"
                  ? "Aucune tâche terminée."
                  : view === "today"
                    ? "Rien à faire aujourd'hui."
                    : "Aucune tâche."}
            </p>
          )}
          {groups.map(({ label, tasks: items }) => (
            <section key={label} aria-label={label}>
              <div className="sticky top-0 z-[1] flex min-h-[28px] items-center justify-between gap-3 bg-subtle px-4 text-xs font-semibold text-accent-text">
                <h2>{label}</h2>
                {label === "Terminées" && !searching ? (
                  <button
                    type="button"
                    onClick={() =>
                      remove(
                        items,
                        items.length > 1
                          ? `Supprimer ${items.length} tâches terminées ?`
                          : `Supprimer « ${items[0].title} » ?`
                      )
                    }
                    className="flex min-h-[28px] items-center gap-1.5 font-medium text-muted hover:text-ink"
                  >
                    <Trash2 size={13} />
                    Tout supprimer
                  </button>
                ) : (
                  <span className="font-normal tabular-nums text-muted">{items.length}</span>
                )}
              </div>
              <ul>
                {items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    today={today}
                    listName={mixed && lists.length ? listName(task.listId) : undefined}
                    open={task.id === openId}
                    onOpen={() => setOpenId(task.id)}
                    onToggle={() => toggle(task)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <div className={`min-w-0 flex-1 ${openTask ? "flex" : "hidden lg:flex"}`}>
        {openTask ? (
          <TaskDetail
            key={openTask.id}
            task={openTask}
            listName={listName(openTask.listId)}
            onBack={() => setOpenId(null)}
            onToggle={() => toggle(openTask)}
            onEdit={() => setEditing(openTask)}
            onDelete={() => remove([openTask], `Supprimer « ${openTask.title} » ?`)}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-surface p-8 text-center text-sm text-muted">
            <ClipboardList size={36} strokeWidth={1.5} />
            Sélectionnez une tâche pour voir le détail
          </div>
        )}
      </div>

      {!openTask && (
        <button
          type="button"
          onClick={create}
          aria-label="Nouvelle tâche"
          className="absolute bottom-4 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-white shadow-lg hover:bg-accent-strong md:hidden"
        >
          <Plus size={24} />
        </button>
      )}

      {editing && (
        <TaskModal
          task={editing}
          lists={lists}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          error={toast.error}
          className="fixed bottom-[calc(150px+env(safe-area-inset-bottom))] right-4 z-[130] md:bottom-4"
        />
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <TasksPage />
    </Suspense>
  );
}

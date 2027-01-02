import { useRef, useState } from "react";
import {
  CalendarCheck,
  CalendarClock,
  CircleCheck,
  Ellipsis,
  List,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import PortalMenu, { MenuItem } from "@/components/mail/PortalMenu";
import IconTile from "@/components/settings/IconTile";
import { DEFAULT_LIST, inTaskView, type Task, type TaskList, type TaskView } from "@/lib/tasks";

const MAIN_VIEWS = [
  { view: "today", label: "Aujourd'hui", icon: CalendarCheck, color: "#C2410C" },
  { view: "upcoming", label: "À venir", icon: CalendarClock, color: "#1D64C8" },
  { view: "all", label: "Toutes", icon: ListTodo, color: "#4338CA" },
  { view: "done", label: "Terminées", icon: CircleCheck, color: "#15803D" },
] as const;

export const taskViewLabel = (view: TaskView, lists: TaskList[]): string =>
  MAIN_VIEWS.find((v) => v.view === view)?.label ??
  [DEFAULT_LIST, ...lists].find((l) => `list:${l.id}` === view)?.name ??
  DEFAULT_LIST.name;

/** Colonne de gauche : création, vues et listes. */
export default function TaskSidebar({
  tasks,
  lists,
  view,
  today,
  onView,
  onCreate,
  onCreateList,
  onRenameList,
  onDeleteList,
}: {
  tasks: Task[];
  lists: TaskList[];
  /** `null` pendant une recherche, qui porte sur toutes les tâches. */
  view: TaskView | null;
  today: string;
  onView: (view: TaskView) => void;
  onCreate: () => void;
  onCreateList: () => void;
  onRenameList: (list: TaskList) => void;
  onDeleteList: (list: TaskList) => void;
}) {
  const [menuList, setMenuList] = useState<TaskList | null>(null);
  const menuRef = useRef<HTMLButtonElement | null>(null);

  const item = (target: TaskView, label: string, icon: React.ReactNode, list?: TaskList) => {
    const selected = view === target;
    return (
      <div
        key={target}
        className={`flex items-center rounded-lg ${
          selected ? "bg-accent-soft text-accent-text" : "hover:bg-subtle"
        }`}
      >
        <button
          type="button"
          aria-current={selected || undefined}
          onClick={() => onView(target)}
          className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-lg pl-2.5 text-left text-sm ${
            selected ? "font-semibold" : ""
          } ${list ? "" : "pr-2.5"}`}
        >
          {icon}
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className={`text-xs tabular-nums ${selected ? "" : "text-muted"}`}>
            {
              tasks.filter(
                (t) => inTaskView(t, target, today) && (target === "done" || !t.done)
              ).length
            }
          </span>
        </button>
        {list && (
          <button
            type="button"
            aria-label={`Actions pour la liste ${list.name}`}
            aria-haspopup="true"
            aria-expanded={menuList?.id === list.id}
            onClick={(e) => {
              menuRef.current = e.currentTarget;
              setMenuList(list);
            }}
            className="flex h-11 w-9 flex-none items-center justify-center rounded-lg text-muted hover:text-ink"
          >
            <Ellipsis size={17} />
          </button>
        )}
      </div>
    );
  };

  const act = (run: (list: TaskList) => void) => () => {
    const list = menuList!;
    setMenuList(null);
    run(list);
  };

  return (
    <aside className="flex h-full w-[260px] flex-none flex-col border-r bg-surface md:w-[244px]">
      <div className="p-3 pt-4">
        <button
          type="button"
          onClick={onCreate}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong"
        >
          <Plus size={18} />
          Nouvelle tâche
        </button>
      </div>

      <nav aria-label="Vues et listes de tâches" className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {MAIN_VIEWS.map(({ view: target, label, icon, color }) =>
          item(target, label, <IconTile icon={icon} color={color} />)
        )}
        <div className="flex items-center justify-between pl-3 pt-3">
          <h2 className="text-xs font-semibold text-muted">Mes listes</h2>
          <button
            type="button"
            title="Nouvelle liste"
            aria-label="Nouvelle liste"
            onClick={onCreateList}
            className="flex h-11 w-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          >
            <Plus size={17} />
          </button>
        </div>
        {item(
          `list:${DEFAULT_LIST.id}`,
          DEFAULT_LIST.name,
          <List size={17} className="ml-1.5 mr-1.5 flex-none text-muted" />
        )}
        {lists.map((list) =>
          item(
            `list:${list.id}`,
            list.name,
            <List size={17} className="ml-1.5 mr-1.5 flex-none text-muted" />,
            list
          )
        )}
      </nav>

      <PortalMenu
        open={menuList !== null}
        anchorRef={menuRef}
        onClose={() => setMenuList(null)}
        width={180}
      >
        <MenuItem icon={<Pencil size={16} />} onClick={act(onRenameList)}>
          Renommer
        </MenuItem>
        <MenuItem icon={<Trash2 size={16} />} danger onClick={act(onDeleteList)}>
          Supprimer
        </MenuItem>
      </PortalMenu>
    </aside>
  );
}

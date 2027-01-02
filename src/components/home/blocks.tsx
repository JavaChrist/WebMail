"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, endOfDay, format, isToday, startOfDay } from "date-fns";
import { fr } from "date-fns/locale";
import { Gift } from "lucide-react";
import { readStyle } from "@/components/mail/readStyle";
import TaskRow from "@/components/tasks/TaskRow";
import { useSettings } from "@/context/SettingsContext";
import { BIRTHDAY_WEEKS, nextBirthdays } from "@/lib/birthdays";
import { contactName, listContacts } from "@/lib/contacts";
import { showNotice } from "@/lib/dialogs";
import { listEvents, PRIORITY_COLORS, type CalendarEvent } from "@/lib/events";
import { blockTitle, type HomeBlock, type HomeBlockType } from "@/lib/homeBlocks";
import { listInboxMessages, listUnreadMessages } from "@/lib/mail/messageService";
import { compareTasks, dayKey, type Task } from "@/lib/tasks";
import { loadTasks, saveTask } from "@/lib/tasksClient";
import type { MailMessage } from "@/types/mail";
import HomePanel, { type PanelActions } from "./HomePanel";

const REFRESH_MS = 2 * 60 * 1000;

/** Données d'un bloc, relues toutes les deux minutes, ou lues une fois. `load` doit être stable. */
function useRefreshed<T>(load: () => Promise<T>, once = false) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const run = () =>
      load().then(
        (value) => {
          if (!active) return;
          setData(value);
          setFailed(false);
        },
        (error) => {
          console.error("Bloc d'accueil non chargé:", error);
          if (active) setFailed(true);
        }
      );
    run();
    const interval = once ? undefined : setInterval(run, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [load, once]);
  return { data, setData, failed };
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="px-5 py-8 text-center text-sm text-muted">{children}</p>
);

/** Attente, échec ou liste vide ; sinon le contenu. */
function Content<T>({
  data,
  failed,
  empty,
  children,
}: {
  data: T[] | null;
  failed: boolean;
  empty: string;
  children: (items: T[]) => React.ReactNode;
}) {
  if (!data) return <Note>{failed ? "Chargement impossible." : "Chargement…"}</Note>;
  return data.length ? children(data) : <Note>{empty}</Note>;
}

const loadUnread = () => listUnreadMessages(10);

function MessagesBlock({
  load,
  empty,
}: {
  load: () => Promise<MailMessage[]>;
  empty: string;
}) {
  const { data, failed } = useRefreshed(load);
  return (
    <Content data={data} failed={failed} empty={empty}>
      {(messages) => (
        <ul className="divide-y divide-line">
          {messages.map((email) => (
            <li key={email.id}>
              <Link
                href={`/email?emailId=${email.id}`}
                className={`block px-5 py-[var(--row-y)] text-sm hover:bg-subtle ${readStyle(email.read)}`}
              >
                <span className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate">
                    {email.from.name || email.from.email || "(inconnu)"}
                  </span>
                  <span className="flex-none text-xs">
                    {format(email.timestamp, isToday(email.timestamp) ? "HH:mm" : "d MMM", {
                      locale: fr,
                    })}
                  </span>
                </span>
                <span className="block truncate">{email.subject || "(sans objet)"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Content>
  );
}

function InboxBlock({ accountId }: { accountId: string }) {
  const load = useCallback(() => listInboxMessages(6, accountId), [accountId]);
  return <MessagesBlock load={load} empty="Aucun message." />;
}

const loadBirthdays = async () => nextBirthdays(await listContacts(), new Date());

/** Tout le carnet est lu : une seule fois par visite. */
function BirthdaysBlock() {
  const { nameFormat } = useSettings().settings.contacts;
  const { data, failed } = useRefreshed(loadBirthdays, true);
  if (data?.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-8 text-center text-sm text-muted">
        <Gift size={40} strokeWidth={1.25} aria-hidden="true" />
        Aucun anniversaire dans les {BIRTHDAY_WEEKS} prochaines semaines.
      </div>
    );
  }
  return (
    <Content data={data} failed={failed} empty="">
      {(birthdays) => (
        <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
          {birthdays.map(({ contact, date, inDays, age }) => (
            <li key={contact.id}>
              <Link
                href={`/contacts?fiche=${contact.id}`}
                className="flex items-center gap-3 px-5 py-[var(--row-y)] text-sm hover:bg-subtle"
              >
                <Gift
                  size={18}
                  aria-hidden="true"
                  className={`flex-none ${inDays ? "text-muted" : "text-accent-text"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {contactName(contact, nameFormat)}
                  </span>
                  <span className="block text-[13px] text-muted first-letter:uppercase">
                    {inDays === 0
                      ? "Aujourd'hui"
                      : inDays === 1
                        ? "Demain"
                        : format(date, "EEEE d MMMM", { locale: fr })}
                  </span>
                </span>
                {!!age && <span className="flex-none text-[13px] text-muted">{age} ans</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Content>
  );
}

async function loadEvents(from: Date, to: Date) {
  return (await listEvents())
    .filter((e) => e.start <= to && e.end > from)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}
const loadToday = () => loadEvents(startOfDay(new Date()), endOfDay(new Date()));
/** À partir de demain : le jour même a son propre bloc. */
const loadWeek = () =>
  loadEvents(startOfDay(addDays(new Date(), 1)), endOfDay(addDays(new Date(), 7)));

function EventsBlock({
  load,
  empty,
  withDay = false,
}: {
  load: () => Promise<CalendarEvent[]>;
  empty: string;
  withDay?: boolean;
}) {
  const { data, failed } = useRefreshed(load);
  const time = (date: Date, other?: Date) =>
    format(
      date,
      withDay
        ? other && dayKey(other) === dayKey(date)
          ? "HH:mm"
          : "EEE d MMM HH:mm"
        : isToday(date)
          ? "HH:mm"
          : "d MMM HH:mm",
      { locale: fr }
    );
  return (
    <Content data={data} failed={failed} empty={empty}>
      {(events) => (
        <ul className="flex flex-col gap-3 px-5 py-4">
          {events.map((event) => (
            <li
              key={event.id}
              className="border-l-4 pl-3 text-sm"
              style={{ borderColor: PRIORITY_COLORS[event.priority] }}
            >
              <span className="block font-medium">{event.title}</span>
              <span className="block text-[13px] text-muted first-letter:uppercase">
                {time(event.start)} à {time(event.end, event.start)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Content>
  );
}

const MAX_TASKS_SHOWN = 8;
const loadPending = async () =>
  (await loadTasks()).tasks
    .filter((t) => !t.done)
    .sort(compareTasks)
    .slice(0, MAX_TASKS_SHOWN);

function TasksBlock() {
  const router = useRouter();
  const { data, setData, failed } = useRefreshed(loadPending);

  // Cochée, la tâche reste barrée jusqu'à la relecture : l'erreur se rattrape.
  const toggle = async (task: Task) => {
    const put = (next: Task) =>
      setData((list) => list && list.map((t) => (t.id === next.id ? next : t)));
    const next = { ...task, done: !task.done };
    put(next);
    try {
      await saveTask(next);
    } catch (error) {
      put(task);
      showNotice(error instanceof Error ? error.message : "La tâche n'a pas pu être modifiée");
    }
  };

  return (
    <Content data={data} failed={failed} empty="Aucune tâche à faire.">
      {(tasks) => (
        <ul className="[&>li:last-child]:border-b-0">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              today={dayKey(new Date())}
              onOpen={() => router.push(`/tasks?tache=${task.id}`)}
              onToggle={() => toggle(task)}
            />
          ))}
        </ul>
      )}
    </Content>
  );
}

const BLOCKS: Record<
  HomeBlockType,
  { link: string; href: string; content: (block: HomeBlock) => React.ReactNode }
> = {
  unread: {
    link: "Ouvrir le courrier",
    href: "/email",
    content: () => <MessagesBlock load={loadUnread} empty="Tout est lu." />,
  },
  inbox: {
    link: "Ouvrir le courrier",
    href: "/email",
    content: ({ accountId }) => <InboxBlock accountId={accountId} />,
  },
  today: {
    link: "Ouvrir l'agenda",
    href: "/calendar",
    content: () => <EventsBlock load={loadToday} empty="Aucun rendez-vous aujourd'hui." />,
  },
  week: {
    link: "Ouvrir l'agenda",
    href: "/calendar",
    content: () => <EventsBlock load={loadWeek} empty="Aucun rendez-vous à venir." withDay />,
  },
  tasks: { link: "Ouvrir les tâches", href: "/tasks", content: () => <TasksBlock /> },
  birthdays: {
    link: "Ouvrir les contacts",
    href: "/contacts",
    content: () => <BirthdaysBlock />,
  },
};

export default function HomeBlockPanel({
  block,
  actions,
}: {
  block: HomeBlock;
  actions: PanelActions;
}) {
  const { link, href, content } = BLOCKS[block.type];
  return (
    <HomePanel title={blockTitle(block)} link={link} href={href} actions={actions}>
      {content(block)}
    </HomePanel>
  );
}

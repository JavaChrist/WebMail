"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { endOfDay, format, isToday, startOfDay } from "date-fns";
import { fr } from "date-fns/locale";
import { auth } from "@/config/firebase";
import { listEvents, PRIORITY_COLORS, type CalendarEvent } from "@/lib/events";
import { listUnreadMessages } from "@/lib/mail/messageService";
import type { MailMessage } from "@/types/mail";
import { readStyle } from "@/components/mail/readStyle";

const REFRESH_MS = 2 * 60 * 1000;

function Panel({
  title,
  link,
  href,
  children,
}: {
  title: string;
  link: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <section className="self-start overflow-hidden rounded-[14px] bg-surface">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <h2 className="font-title text-lg font-semibold">{title}</h2>
        <Link href={href} className="text-sm font-medium text-accent-text hover:underline">
          {link}
        </Link>
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="px-5 py-8 text-center text-sm text-muted">{children}</p>
);

export default function AppPage() {
  const router = useRouter();
  // `null` : pas encore chargé.
  const [unread, setUnread] = useState<MailMessage[] | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;

    const load = () => {
      listUnreadMessages(15)
        .then(setUnread)
        .catch((error) => console.error("Erreur lors du chargement des emails:", error));
      listEvents()
        .then((list) => {
          const now = new Date();
          setEvents(
            list
              .filter((e) => e.start <= endOfDay(now) && e.end > startOfDay(now))
              .sort((a, b) => a.start.getTime() - b.start.getTime())
          );
        })
        .catch((error) => console.error("Erreur lors du chargement de l'agenda:", error));
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      clearInterval(interval);
      if (!user) return router.push("/login");
      load();
      interval = setInterval(load, REFRESH_MS);
    });
    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [router]);

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-5 p-4 sm:p-8">
      <h1 className="on-bg font-title text-[1.75rem] font-semibold first-letter:uppercase">
        {format(new Date(), "EEEE d MMMM", { locale: fr })}
      </h1>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Panel title="Messages non lus" link="Ouvrir le courrier" href="/email">
          {!unread ? (
            <Empty>Chargement…</Empty>
          ) : !unread.length ? (
            <Empty>Tout est lu.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {unread.map((email) => (
                <li key={email.id}>
                  <Link
                    href={`/email?emailId=${email.id}`}
                    className={`block px-5 py-[var(--row-y)] text-sm hover:bg-subtle ${readStyle(false)}`}
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="min-w-0 flex-1 truncate">
                        {email.from.name || email.from.email || "(inconnu)"}
                      </span>
                      <span className="flex-none text-xs">
                        {format(
                          email.timestamp,
                          isToday(email.timestamp) ? "HH:mm" : "d MMM",
                          { locale: fr }
                        )}
                      </span>
                    </span>
                    <span className="block truncate">{email.subject || "(sans objet)"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Rendez-vous du jour" link="Ouvrir l'agenda" href="/calendar">
          {!events ? (
            <Empty>Chargement…</Empty>
          ) : !events.length ? (
            <Empty>Aucun rendez-vous aujourd&apos;hui.</Empty>
          ) : (
            <ul className="flex flex-col gap-3 px-5 py-4">
              {events.map((event) => (
                <li
                  key={event.id}
                  className="border-l-4 pl-3 text-sm"
                  style={{ borderColor: PRIORITY_COLORS[event.priority] }}
                >
                  <span className="block font-medium">{event.title}</span>
                  <span className="text-[13px] text-muted">
                    {format(event.start, isToday(event.start) ? "HH:mm" : "d MMM HH:mm", { locale: fr })}
                    {" à "}
                    {format(event.end, isToday(event.end) ? "HH:mm" : "d MMM HH:mm", { locale: fr })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

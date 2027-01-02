"use client";
import { useState, useEffect, useMemo } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  Views,
  View,
  EventProps,
} from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import {
  addDays,
  addHours,
  addMonths,
  addWeeks,
  format,
  getDay,
  parse,
  startOfHour,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import { Users, CheckSquare, Bell, User, FileText } from "lucide-react";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
} from "firebase/firestore";
import { db, auth } from "@/config/firebase";
import "../styles/calendar.css";
import EventModal from "./EventModal";
import { listEvents, PRIORITY_COLORS, type CalendarEvent } from "@/lib/events";
import { useSettings } from "@/context/SettingsContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { showNotice } from "@/lib/dialogs";

// Icônes et labels des catégories
const categories = {
  meeting: { icon: Users, label: "Réunions" },
  task: { icon: CheckSquare, label: "Tâches" },
  reminder: { icon: Bell, label: "Rappels" },
  personal: { icon: User, label: "Personnel" },
  other: { icon: FileText, label: "Autre" },
} as const;

/** Durée de la vue liste de react-big-calendar. */
const DEFAULT_AGENDA_DAYS = 30;

// Localisation française
const locales = { fr };
const localizers = {
  0: makeLocalizer(0),
  1: makeLocalizer(1),
};

function makeLocalizer(weekStartsOn: 0 | 1) {
  return dateFnsLocalizer({
    format,
    parse,
    startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn }),
    getDay,
    locales,
  });
}

/** « 09:00 », ou « 09:00 / 03:00 » avec un second fuseau horaire. */
function gutterLabel(date: Date, zone: string): string {
  const local = format(date, "HH:mm");
  if (!zone) return local;
  const other = new Intl.DateTimeFormat("fr-FR", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${local} / ${other}`;
}

function timeRange({ start, end }: { start: Date; end: Date }): string {
  const sameDay = start.toDateString() === end.toDateString();
  const pattern = sameDay ? "HH:mm" : "EEE d MMM HH:mm";
  return `${format(start, pattern, { locale: fr })} - ${format(end, pattern, { locale: fr })}`;
}

// Traduction française complète
const messages = {
  today: "Aujourd'hui",
  previous: "Précédent",
  next: "Suivant",
  month: "Mois",
  week: "Semaine",
  day: "Jour",
  agenda: "Liste",
  date: "Date",
  time: "Heure",
  event: "Événement",
  allDay: "Toute la journée",
  work_week: "Semaine de travail",
  yesterday: "Hier",
  tomorrow: "Demain",
  noEventsInRange: "Aucun événement dans cette période.",
  showMore: (total: number) => `+ ${total} événement(s) supplémentaire(s)`,
};

// Formats personnalisés
const formats = {
  // La colonne donne déjà le jour : on ne le répète que s'il change.
  eventTimeRangeFormat: timeRange,
  dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
    `${format(start, "dd MMMM", { locale: fr })} - ${format(end, "dd MMMM", {
      locale: fr,
    })}`,
  dayHeaderFormat: (date: Date) => format(date, "cccc dd MMMM", { locale: fr }),
  dayFormat: (date: Date) => format(date, "cccc dd", { locale: fr }),
  weekdayFormat: (date: Date) => format(date, "EEE", { locale: fr }),
  monthHeaderFormat: (date: Date) => format(date, "MMMM yyyy", { locale: fr }),
  // Formats pour l'agenda
  agendaDateFormat: (date: Date) =>
    format(date, "EEE d MMM", { locale: fr }),
  agendaTimeFormat: (date: Date) => format(date, "HH:mm", { locale: fr }),
  agendaTimeRangeFormat: timeRange,
  // Format pour les en-têtes de section dans l'agenda
  agendaHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
    `${format(start, "dd MMMM yyyy", { locale: fr })} - ${format(
      end,
      "dd MMMM yyyy",
      { locale: fr }
    )}`,
};

// Composant personnalisé pour les événements
const CustomEventComponent = ({ event }: EventProps<CalendarEvent>) => {
  const Icon = (categories[event.category] ?? categories.other).icon;
  return (
    <div className="flex items-center gap-1 h-full w-full pl-1 event-content">
      <Icon size={14} className="flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{event.title}</div>
        {event.description && (
          <div className="text-xs opacity-75 truncate">{event.description}</div>
        )}
      </div>
    </div>
  );
};

// Composant personnalisé pour l'affichage des événements en vue agenda
const AgendaEventComponent = ({ event }: { event: CalendarEvent }) => {
  const Icon = (categories[event.category] ?? categories.other).icon;
  return (
    <div
      className="flex cursor-pointer items-center gap-2 border-l-4 pl-2.5"
      style={{ borderColor: PRIORITY_COLORS[event.priority] }}
    >
      <Icon size={14} className="flex-shrink-0" />
      <span>{event.title}</span>
    </div>
  );
};

export default function MyCalendar() {
  const { calendar } = useSettings().settings;
  const { dayStart, dayEnd, workDays, secondZone } = calendar;
  // Sur mobile, on ouvre en vue Agenda (fitte la largeur, liste lisible) ;
  // sur ordinateur et tablette, la vue choisie dans les réglages.
  const [view, setView] = useState<View>(() =>
    typeof window !== "undefined" && window.innerWidth < 768
      ? Views.AGENDA
      : calendar.view
  );
  const [date, setDate] = useState(new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | undefined>(
    undefined
  );
  const [selectedSlot, setSelectedSlot] = useState<
    | {
      start: Date;
      end: Date;
    }
    | undefined
  >(undefined);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Charger les événements depuis Firebase au montage du composant
  useEffect(() => {
    const loadEvents = async () => {
      // Attendre que l'utilisateur soit authentifié
      if (!auth.currentUser) {
        return;
      }

      try {
        setEvents(await listEvents());
      } catch (error) {
        console.error("Erreur lors du chargement des événements:", error);
      }
    };

    // Écouter les changements d'authentification
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setAuthLoading(false);
      if (user) {
        setIsAuthenticated(true);
        loadEvents();
      } else {
        setIsAuthenticated(false);
        setEvents([]);
      }
    });

    // Nettoyage de l'écoute
    return () => unsubscribe();
  }, []);

  const handleSelect = ({ start, end }: { start: Date; end: Date }) => {
    if (!isAuthenticated) {
      showNotice("Connectez-vous pour créer un rendez-vous");
      return;
    }
    setSelectedEvent(undefined);
    setSelectedSlot({ start, end });
    setIsModalOpen(true);
  };

  const handleEventClick = (event: CalendarEvent) => {
    if (!isAuthenticated) {
      showNotice("Connectez-vous pour modifier un rendez-vous");
      return;
    }
    setSelectedEvent(event);
    setSelectedSlot(undefined);
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (eventData: CalendarEvent) => {
    if (!auth.currentUser) {
      console.error("Utilisateur non authentifié");
      showNotice("Connectez-vous pour enregistrer un rendez-vous");
      return;
    }

    try {
      const { id, ...fields } = eventData;
      const eventToSave = {
        ...fields,
        userId: auth.currentUser.uid,
        start: Timestamp.fromDate(eventData.start),
        end: Timestamp.fromDate(eventData.end),
        description: eventData.description || "",
      };
      if (id) {
        await updateDoc(doc(db, "events", id), eventToSave);
        setEvents((prev) => prev.map((e) => (e.id === id ? eventData : e)));
      } else {
        const ref = await addDoc(collection(db, "events"), eventToSave);
        setEvents((prev) => [...prev, { ...eventData, id: ref.id }]);
      }
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erreur lors de la sauvegarde de l'événement:", error);
      showNotice("Le rendez-vous n'a pas été enregistré");
    }
  };

  const handleDeleteEvent = async (eventToDelete: CalendarEvent) => {
    if (!auth.currentUser) {
      console.error("Utilisateur non authentifié");
      showNotice("Connectez-vous pour supprimer un rendez-vous");
      return;
    }

    try {
      await deleteDoc(doc(db, "events", eventToDelete.id));
      setEvents((prev) => prev.filter((event) => event.id !== eventToDelete.id));
      setIsModalOpen(false);
    } catch (error) {
      console.error("Erreur lors de la suppression de l'événement:", error);
      showNotice("Le rendez-vous n'a pas été supprimé");
    }
  };

  const eventPropGetter = (event: CalendarEvent) => ({
    style: { "--p": PRIORITY_COLORS[event.priority] } as React.CSSProperties,
  });

  const isWorkDay = (day: Date) => workDays.includes(day.getDay());
  const dayPropGetter = (day: Date) =>
    isWorkDay(day) ? {} : { className: "rbc-off-hours" };
  const slotPropGetter = (slot: Date) =>
    isWorkDay(slot) && slot.getHours() >= dayStart && slot.getHours() < dayEnd
      ? {}
      : { className: "rbc-off-hours" };

  const allFormats = useMemo(
    () => ({
      ...formats,
      timeGutterFormat: (date: Date) => gutterLabel(date, secondZone),
    }),
    [secondZone]
  );
  const scrollToTime = useMemo(() => new Date(1970, 0, 1, dayStart), [dayStart]);

  const handleViewChange = (newView: View) => {
    setView(newView);
    // Si on passe en vue agenda, on s'assure d'être sur la semaine en cours
    if (newView === Views.AGENDA) {
      setDate(new Date());
    }
  };

  // La liste couvre un mois glissant ; les autres vues, leur propre période.
  const shiftPeriod = (step: 1 | -1) =>
    setDate((d) =>
      view === Views.DAY
        ? addDays(d, step)
        : view === Views.WEEK
          ? addWeeks(d, step)
          : view === Views.MONTH
            ? addMonths(d, step)
            : addDays(d, step * DEFAULT_AGENDA_DAYS)
    );
  useShortcuts(
    isAuthenticated
      ? {
          // À la prochaine heure pleine, pour une heure.
          calendarNew: () => {
            const start = addHours(startOfHour(new Date()), 1);
            handleSelect({ start, end: addHours(start, 1) });
          },
          calendarDay: () => handleViewChange(Views.DAY),
          calendarWeek: () => handleViewChange(Views.WEEK),
          calendarMonth: () => handleViewChange(Views.MONTH),
          calendarList: () => handleViewChange(Views.AGENDA),
          calendarNext: () => shiftPeriod(1),
          calendarPrevious: () => shiftPeriod(-1),
          calendarToday: () => setDate(new Date()),
        }
      : {}
  );

  // Affichage de chargement pendant l'authentification
  if (authLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent-text mx-auto mb-4"></div>
          <p className="text-muted">Chargement du calendrier...</p>
        </div>
      </div>
    );
  }

  // Affichage si non authentifié
  if (!isAuthenticated) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted mb-4">Vous devez être connecté pour accéder au calendrier</p>
          <button
            onClick={() => window.location.href = '/login'}
            className="min-h-[44px] rounded-[10px] bg-accent px-4 font-semibold text-white hover:bg-accent-strong"
          >
            Se connecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full">
      <Calendar
        localizer={localizers[calendar.weekStart]}
        events={events}
        startAccessor="start"
        endAccessor="end"
        style={{ height: "100%" }}
        messages={messages}
        culture="fr"
        formats={allFormats}
        step={calendar.step}
        timeslots={60 / calendar.step}
        scrollToTime={scrollToTime}
        dayPropGetter={dayPropGetter}
        slotPropGetter={slotPropGetter}
        view={view}
        onView={handleViewChange}
        date={date}
        onNavigate={setDate}
        selectable={true}
        onSelectSlot={handleSelect}
        onSelectEvent={handleEventClick}
        eventPropGetter={eventPropGetter}
        components={{
          event: CustomEventComponent,
          agenda: {
            event: AgendaEventComponent,
          },
        }}
      />
      {isModalOpen && (
        <EventModal
          onClose={() => {
            setIsModalOpen(false);
            setSelectedEvent(undefined);
            setSelectedSlot(undefined);
          }}
          selectedEvent={selectedEvent}
          selectedSlot={selectedSlot}
          onSave={handleSaveEvent}
          onDelete={handleDeleteEvent}
        />
      )}
    </div>
  );
}

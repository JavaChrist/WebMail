"use client";

import { useSettings } from "@/context/SettingsContext";
import type { Settings } from "@/lib/settings";
import { Card, Group, Select, Toggle } from "./ui";

const DAYS = [
  { day: 1, label: "Lundi" },
  { day: 2, label: "Mardi" },
  { day: 3, label: "Mercredi" },
  { day: 4, label: "Jeudi" },
  { day: 5, label: "Vendredi" },
  { day: 6, label: "Samedi" },
  { day: 0, label: "Dimanche" },
];

const ZONES: { value: Settings["calendar"]["secondZone"]; label: string }[] = [
  { value: "", label: "Aucun" },
  { value: "Europe/London", label: "Londres" },
  { value: "America/New_York", label: "New York" },
  { value: "America/Los_Angeles", label: "Los Angeles" },
  { value: "America/Montreal", label: "Montréal" },
  { value: "Asia/Dubai", label: "Dubaï" },
  { value: "Asia/Tokyo", label: "Tokyo" },
];

const hourChoices = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    value: from + i,
    label: `${String(from + i).padStart(2, "0")}:00`,
  }));

export default function CalendarSection() {
  const { settings, update } = useSettings();
  const calendar = settings.calendar;
  const set = (values: Partial<Settings["calendar"]>) => update("calendar", values);

  return (
    <>
      <Card title="Disposition" description="Échelle de temps et vue d'ouverture" open>
        <div className="flex flex-wrap gap-4">
          <Select
            label="Échelle de temps"
            value={calendar.step}
            choices={[
              { value: 15, label: "15 minutes" },
              { value: 30, label: "30 minutes" },
              { value: 60, label: "60 minutes" },
            ]}
            onChange={(step) => set({ step })}
          />
          <Select
            label="Vue par défaut"
            value={calendar.view}
            choices={[
              { value: "day", label: "Jour" },
              { value: "week", label: "Semaine" },
              { value: "month", label: "Mois" },
              { value: "agenda", label: "Liste" },
            ]}
            onChange={(view) => set({ view })}
          />
        </div>
        <p className="text-[13px] text-muted">
          Sur téléphone, l&apos;agenda s&apos;ouvre toujours en liste.
        </p>
      </Card>

      <Card title="Votre semaine" description="Horaires de travail et semaine ouvrée">
        <div className="flex flex-wrap gap-4">
          <Select
            label="Premier jour"
            value={calendar.weekStart}
            choices={[
              { value: 1, label: "Lundi" },
              { value: 0, label: "Dimanche" },
            ]}
            onChange={(weekStart) => set({ weekStart })}
          />
          <Select
            label="Début de journée"
            value={calendar.dayStart}
            choices={hourChoices(0, calendar.dayEnd - 1)}
            onChange={(dayStart) => set({ dayStart })}
          />
          <Select
            label="Fin de journée"
            value={calendar.dayEnd}
            choices={hourChoices(calendar.dayStart + 1, 24)}
            onChange={(dayEnd) => set({ dayEnd })}
          />
        </div>
        <Group
          title="Jours travaillés"
          hint="Le reste de la semaine est grisé, mais on peut toujours y placer un rendez-vous."
        >
          <div className="flex flex-wrap gap-x-6">
            {DAYS.map(({ day, label }) => (
              <Toggle
                key={day}
                label={label}
                checked={calendar.workDays.includes(day)}
                onChange={(on) =>
                  set({
                    workDays: on
                      ? [...calendar.workDays, day]
                      : calendar.workDays.filter((d) => d !== day),
                  })
                }
              />
            ))}
          </div>
        </Group>
      </Card>

      <Card
        title="Second fuseau horaire"
        description="Une autre heure à côté de la vôtre, en vues Jour et Semaine"
      >
        <Select
          label="Second fuseau"
          value={calendar.secondZone}
          choices={ZONES}
          onChange={(secondZone) => set({ secondZone })}
        />
      </Card>
    </>
  );
}

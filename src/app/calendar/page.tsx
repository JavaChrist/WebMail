"use client";
import MyCalendar from "@/components/Calendar";

export default function CalendarPage() {
  return (
    // Hauteur définie, pour que la grille du mois ne s'effondre pas.
    <div className="h-full p-3 sm:p-5">
      <MyCalendar />
    </div>
  );
}

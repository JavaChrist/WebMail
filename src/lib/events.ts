import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/config/firebase";
import { currentUid } from "./mail/apiClient";

export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  priority: "low" | "medium" | "high";
  category: "meeting" | "task" | "reminder" | "personal" | "other";
  description?: string;
  userId?: string;
}

export const PRIORITY_COLORS: Record<CalendarEvent["priority"], string> = {
  low: "#22c55e", // vert
  medium: "#eab308", // jaune
  high: "#ef4444", // rouge
};

export async function listEvents(): Promise<CalendarEvent[]> {
  const snap = await getDocs(
    query(collection(db, "events"), where("userId", "==", currentUid()))
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      ...data,
      // En dernier : d'anciens événements contiennent un champ `id` vide.
      id: d.id,
      start: data.start.toDate(),
      end: data.end.toDate(),
    } as CalendarEvent;
  });
}

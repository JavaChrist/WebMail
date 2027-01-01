import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "@/lib/mail/apiAuth";
import { parseDate, toParis } from "./dates";
import { docId, includesAll, type ToolSet } from "./toolkit";

const events = () => adminDb.collection("events");
const MAX_EVENTS = 200;

const date = (label: string) =>
  z.string().describe(`${label}, format 2027-01-31T14:30, heure de Paris sauf fuseau indiqué`);
const fields = {
  description: z.string().max(5000).optional(),
  category: z.enum(["meeting", "task", "reminder", "personal", "other"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
};

const view = (id: string, data: DocumentData) => ({
  id,
  title: data.title,
  start: toParis(data.start.toDate()),
  end: toParis(data.end.toDate()),
  description: data.description || undefined,
  category: data.category,
  priority: data.priority,
});

function checkRange(start: Date, end: Date) {
  if (end <= start) throw new ApiError("La fin doit être après le début");
}

async function ownEvent(uid: string, id: string) {
  const ref = events().doc(docId(id));
  const data = (await ref.get()).data();
  if (!data || data.userId !== uid) throw new ApiError("Rendez-vous introuvable", 404);
  return { ref, data };
}

export const addCalendarTools: ToolSet = (tool, { uid }) => {
  tool(
    "list_events",
    {
      title: "Consulter l'agenda",
      description:
        "Rendez-vous de l'agenda WebMail entre deux dates, du plus proche au plus lointain.",
      kind: "read",
      input: {
        from: date("Début de la période"),
        to: date("Fin de la période (une date seule inclut toute la journée)"),
        query: z.string().optional().describe("Mots cherchés dans le titre et la description"),
      },
    },
    async ({ from, to, query }) => {
      const start = parseDate(from, "from");
      const end = parseDate(to, "to", true);
      const snap = await events().where("userId", "==", uid).get();
      const found = snap.docs
        .filter((d) => {
          const data = d.data();
          return (
            data.start.toDate() <= end &&
            data.end.toDate() >= start &&
            includesAll(query, [data.title, data.description])
          );
        })
        .sort((a, b) => a.data().start.toMillis() - b.data().start.toMillis());
      return {
        events: found.slice(0, MAX_EVENTS).map((d) => view(d.id, d.data())),
        truncated: found.length > MAX_EVENTS,
      };
    }
  );

  tool(
    "create_event",
    {
      title: "Créer un rendez-vous",
      description: "Ajoute un rendez-vous à l'agenda WebMail. N'invite personne.",
      kind: "add",
      input: {
        title: z.string().trim().min(1).max(300),
        start: date("Début"),
        end: date("Fin"),
        ...fields,
      },
    },
    async ({ title, start, end, description, category, priority }) => {
      const data = {
        userId: uid,
        title,
        start: Timestamp.fromDate(parseDate(start, "start")),
        end: Timestamp.fromDate(parseDate(end, "end")),
        description: description ?? "",
        category: category ?? "meeting",
        priority: priority ?? "medium",
      };
      checkRange(data.start.toDate(), data.end.toDate());
      const ref = await events().add(data);
      return view(ref.id, data);
    }
  );

  tool(
    "update_event",
    {
      title: "Modifier un rendez-vous",
      description:
        "Modifie un rendez-vous. Seuls les champs fournis changent ; déplacer le début sans donner la fin conserve la durée.",
      kind: "change",
      input: {
        id: z.string(),
        title: z.string().trim().min(1).max(300).optional(),
        start: date("Début").optional(),
        end: date("Fin").optional(),
        ...fields,
      },
    },
    async ({ id, title, start, end, description, category, priority }) => {
      const { ref, data } = await ownEvent(uid, id);
      const oldStart: Date = data.start.toDate();
      const oldEnd: Date = data.end.toDate();
      const nextStart = start ? parseDate(start, "start") : oldStart;
      const nextEnd = end
        ? parseDate(end, "end")
        : new Date(nextStart.getTime() + oldEnd.getTime() - oldStart.getTime());
      checkRange(nextStart, nextEnd);
      await ref.update({
        title,
        description,
        category,
        priority,
        start: Timestamp.fromDate(nextStart),
        end: Timestamp.fromDate(nextEnd),
      });
      return view(ref.id, (await ref.get()).data() as DocumentData);
    }
  );

  tool(
    "delete_event",
    {
      title: "Supprimer un rendez-vous",
      description:
        "Supprime définitivement un rendez-vous. À n'utiliser que si la personne l'a demandé pour ce rendez-vous précis.",
      kind: "delete",
      input: { id: z.string() },
    },
    async ({ id }) => {
      const { ref, data } = await ownEvent(uid, id);
      await ref.delete();
      return { deleted: view(ref.id, data) };
    }
  );
};

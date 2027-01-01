import { Timestamp, type QuerySnapshot } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "@/lib/mail/apiAuth";
import { DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";
import { parseDate, toParis } from "./dates";
import { spend } from "./grants";
import { freeSpans, type Span } from "./slots";
import type { ToolSet } from "./toolkit";

/** Par assistant et par jour : borne les dégâts d'un appelant insistant. */
const MAX_BOOKED = 20;
/** Un rendez-vous se prend au plus six mois à l'avance. */
const HORIZON_MS = 183 * 86_400_000;
const MAX_PERIOD_MS = 31 * 86_400_000;
const MAX_SPANS = 40;

const date = (label: string) =>
  z.string().describe(`${label}, format 2027-01-31T14:30, heure de Paris sauf fuseau indiqué`);

const spans = (snap: QuerySnapshot): Span[] =>
  snap.docs.map((d) => ({ start: d.data().start.toDate(), end: d.data().end.toDate() }));

async function loadHours(uid: string) {
  const saved = await adminDb.collection("userSettings").doc(uid).get();
  return mergeSettings(DEFAULT_SETTINGS, saved.data()).calendar;
}

/** Prise de rendez-vous par un tiers : rien du contenu de l'agenda n'est rendu. */
export const addBookingTools: ToolSet = (tool, { uid, grantId, name }) => {
  const events = adminDb.collection("events");
  const mine = events.where("userId", "==", uid);

  tool(
    "find_free_slots",
    {
      title: "Trouver un créneau libre",
      description:
        "Plages libres aux jours et heures de travail, sur 31 jours au plus. Un rendez-vous peut commencer à tout moment d'une plage s'il y tient en entier.",
      kind: "read",
      input: {
        from: date("Début de la période"),
        to: date("Fin de la période (une date seule inclut toute la journée)"),
        minutes: z.number().int().min(5).max(480).default(30).describe("Durée souhaitée"),
      },
    },
    async ({ from, to, minutes }) => {
      const start = new Date(Math.max(parseDate(from, "from").getTime(), Date.now()));
      const end = parseDate(to, "to", true);
      if (end <= start) throw new ApiError("La période doit être à venir");
      if (end.getTime() - start.getTime() > MAX_PERIOD_MS) {
        throw new ApiError("Période trop longue : 31 jours au plus");
      }
      const [snap, hours] = await Promise.all([mine.get(), loadHours(uid)]);
      const free = freeSpans(spans(snap), { start, end }, hours, minutes);
      return {
        free: free
          .slice(0, MAX_SPANS)
          .map((s) => ({ start: toParis(s.start), end: toParis(s.end) })),
      };
    }
  );

  tool(
    "book_appointment",
    {
      title: "Prendre un rendez-vous",
      description:
        "Inscrit un rendez-vous sur un créneau libre. Refusé si le créneau est pris ou hors des heures de travail. N'envoie aucune invitation.",
      kind: "add",
      input: {
        start: date("Début"),
        minutes: z.number().int().min(5).max(480).default(30),
        with: z.string().trim().min(1).max(120).describe("Nom de la personne reçue"),
        phone: z.string().trim().max(40).optional(),
        subject: z.string().trim().max(200).optional(),
        notes: z.string().trim().max(2000).optional(),
      },
    },
    async ({ start, minutes, with: guest, phone, subject, notes }) => {
      const begins = parseDate(start, "start");
      const ends = new Date(begins.getTime() + minutes * 60_000);
      if (begins.getTime() < Date.now()) throw new ApiError("Ce créneau est passé");
      if (begins.getTime() > Date.now() + HORIZON_MS) {
        throw new ApiError("Rendez-vous possible six mois à l'avance au plus");
      }
      const hours = await loadHours(uid);
      const wanted = { start: begins, end: ends };
      const isFree = (snap: QuerySnapshot) =>
        freeSpans(spans(snap), wanted, hours, minutes).length > 0;
      const taken = new ApiError("Créneau indisponible, voir find_free_slots", 409);
      if (!isFree(await mine.get())) throw taken;
      await spend(grantId, "booked", MAX_BOOKED);
      // Relu dans la transaction : deux appels ne prennent pas le même créneau.
      await adminDb.runTransaction(async (tx) => {
        if (!isFree(await tx.get(mine))) throw taken;
        tx.create(events.doc(), {
          userId: uid,
          title: subject ? `${guest} : ${subject}` : guest,
          start: Timestamp.fromDate(begins),
          end: Timestamp.fromDate(ends),
          description: [`Pris par ${name}`, phone && `Téléphone : ${phone}`, notes]
            .filter(Boolean)
            .join("\n"),
          category: "meeting",
          priority: "medium",
        });
      });
      return { booked: true, start: toParis(begins), end: toParis(ends) };
    }
  );
};

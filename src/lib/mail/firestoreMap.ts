import { Timestamp } from "firebase/firestore";

/** Convertit une date Firestore (Timestamp, Date, ISO, millisecondes) en Date. */
export function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") return new Date(value);
  return new Date();
}

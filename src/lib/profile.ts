/** Coordonnées de l'utilisateur, gardées avec ses réglages. */
export const PROFILE_LIMITS = {
  firstName: 80,
  lastName: 80,
  company: 120,
  role: 120,
  phone: 40,
  address: 200,
  zip: 20,
  city: 100,
  note: 2000,
} as const;
export type ProfileText = keyof typeof PROFILE_LIMITS;

/** Une photo réduite pèse une dizaine de Ko ; au-delà, elle ne vient pas d'ici. */
const PHOTO_MAX = 80_000;

export const boundedText =
  (max: number) =>
  (value: unknown): string | undefined =>
    typeof value === "string" ? value.slice(0, max) : undefined;

/** Photo au format JPEG écrit dans une adresse `data:`, ou "" sans photo. */
export const readPhoto = (value: unknown): string | undefined =>
  typeof value === "string" &&
  value.length <= PHOTO_MAX &&
  /^(data:image\/jpeg;base64,[a-z0-9+/]+=*)?$/i.test(value)
    ? value
    : undefined;

type Named = { firstName: string; lastName: string };

export const fullName = ({ firstName, lastName }: Named) =>
  [firstName, lastName].filter(Boolean).join(" ");

/** « Alex Martin » → « AM » ; vide sans nom. */
export const initials = ({ firstName, lastName }: Named) =>
  [firstName, lastName].map((name) => Array.from(name.trim())[0] ?? "").join("").toUpperCase();

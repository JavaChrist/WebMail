import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from "firebase/firestore";
import type { Contact } from "@/types/contact";
import { db } from "@/config/firebase";
import type { Settings } from "@/lib/settings";
import type { MailAddress } from "@/types/mail";
import { currentUid } from "./mail/apiClient";
import { contactsToVcf, parseVcf } from "./vcard";
import { saveBlob } from "./download";

const COLLECTION = "contacts";
/** Limite d'écritures d'un lot Firestore : 500. */
const BATCH_SIZE = 400;

export async function listContacts(): Promise<Contact[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTION), where("userId", "==", currentUid()))
  );
  return snap.docs.map((d) => {
    const data = d.data() as Partial<Contact>;
    return {
      id: d.id,
      userId: data.userId,
      nom: data.nom || "",
      prenom: data.prenom || "",
      email: data.email || "",
      telephone: data.telephone || "",
      entreprise: data.entreprise || "",
      adresse: data.adresse || "",
      codePostal: data.codePostal || "",
      ville: data.ville || "",
      notes: data.notes || "",
      anniversaire: data.anniversaire || "",
      categorie: data.categorie || "other",
    };
  });
}

/** Crée ou modifie un contact ; renvoie le contact avec son identifiant. */
export async function saveContact(contact: Contact): Promise<Contact> {
  const now = new Date();
  const { id, ...fields } = contact;
  const data = { ...fields, userId: currentUid(), updatedAt: now };
  if (id) {
    await updateDoc(doc(db, COLLECTION, id), data);
    return contact;
  }
  const ref = await addDoc(collection(db, COLLECTION), { ...data, createdAt: now });
  return { ...contact, id: ref.id };
}

/** Écrit par lots successifs : au-delà de 400 fiches, l'ensemble n'est pas atomique. */
async function inBatches<T>(
  items: T[],
  write: (batch: WriteBatch, item: T) => void
): Promise<void> {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    items.slice(i, i + BATCH_SIZE).forEach((item) => write(batch, item));
    await batch.commit();
  }
}

export const deleteContacts = (ids: string[]): Promise<void> =>
  inBatches(ids, (batch, id) => batch.delete(doc(db, COLLECTION, id)));

export function categorizeContacts(
  ids: string[],
  categorie: Contact["categorie"]
): Promise<void> {
  const updatedAt = new Date();
  return inBatches(ids, (batch, id) =>
    batch.update(doc(db, COLLECTION, id), { categorie, updatedAt })
  );
}

async function addContacts(contacts: Contact[]): Promise<void> {
  const userId = currentUid();
  const now = new Date();
  await inBatches(contacts, (batch, contact) =>
    batch.set(doc(collection(db, COLLECTION)), {
      ...contact,
      userId,
      createdAt: now,
      updatedAt: now,
    })
  );
}

export function exportContacts(contacts: Contact[], fileName = "contacts.vcf"): void {
  saveBlob(new Blob([contactsToVcf(contacts)], { type: "text/vcard" }), fileName);
}

/**
 * Importe un fichier vCard ; réimporter le même fichier n'ajoute rien. Une fiche
 * déjà connue sans anniversaire reçoit celui du fichier, rien d'autre n'y change.
 */
export async function importContacts(
  file: File
): Promise<{ added: number; skipped: number; birthdays: number }> {
  const parsed = parseVcf(await file.text());
  if (!parsed.length) throw new Error("Aucun contact lisible dans ce fichier");
  const keyOf = (c: Contact) =>
    [c.nom, c.prenom, c.email].join("|").trim().toLowerCase();
  const existing = await listContacts();
  const known = new Set(existing.map(keyOf));
  const dates = new Map(
    parsed.flatMap((c) => (c.anniversaire ? [[keyOf(c), c.anniversaire] as const] : []))
  );
  const dated = existing.filter((c) => !c.anniversaire && dates.has(keyOf(c)));
  const added = parsed.filter((c) => {
    const key = keyOf(c);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  await addContacts(added);
  const updatedAt = new Date();
  await inBatches(dated, (batch, contact) =>
    batch.update(doc(db, COLLECTION, contact.id!), {
      anniversaire: dates.get(keyOf(contact)),
      updatedAt,
    })
  );
  return {
    added: added.length,
    skipped: parsed.length - added.length,
    birthdays: dated.length,
  };
}

/** « Camille Roussel » → prénom et nom ; sans nom, l'adresse sert de nom. */
export function contactFromAddress({ name, email }: MailAddress): Contact {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    prenom: words.length > 1 ? words[0] : "",
    nom: words.length > 1 ? words.slice(1).join(" ") : words[0] ?? email.split("@")[0],
    email: email.trim(),
    telephone: "",
    categorie: "other",
  };
}

/** Ajoute les destinataires encore absents du carnet d'adresses. */
export async function addMissingContacts(recipients: MailAddress[]): Promise<void> {
  const known = new Set(
    (await listContacts()).map((c) => c.email.trim().toLowerCase())
  );
  const missing = recipients.filter(({ email }) => {
    const key = email.trim().toLowerCase();
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
  await addContacts(missing.map(contactFromAddress));
}

export function contactName(
  { nom, prenom }: Pick<Contact, "nom" | "prenom">,
  format: Settings["contacts"]["nameFormat"]
): string {
  if (!prenom || !nom) return prenom || nom;
  switch (format) {
    case "last":
      return `${nom} ${prenom}`;
    case "lastComma":
      return `${nom}, ${prenom}`;
    default:
      return `${prenom} ${nom}`;
  }
}

/** Lien vers l'adresse postale, ou `null` si les cartes sont désactivées. */
export function mapUrl(
  { adresse, codePostal, ville }: Pick<Contact, "adresse" | "codePostal" | "ville">,
  provider: Settings["contacts"]["maps"]
): string | null {
  const place = [adresse, [codePostal, ville].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  if (!place || provider === "none") return null;
  const q = encodeURIComponent(place);
  return provider === "osm"
    ? `https://www.openstreetmap.org/search?query=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

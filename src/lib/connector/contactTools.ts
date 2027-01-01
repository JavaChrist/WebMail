import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { z } from "zod";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "@/lib/mail/apiAuth";
import { isValidEmail } from "@/lib/mail/text";
import { docId, includesAll, type ToolSet } from "./toolkit";

const contacts = () => adminDb.collection("contacts");

/** Nom de chaque champ pour l'assistant, et dans la base. */
const FIELDS = {
  first_name: "prenom",
  last_name: "nom",
  email: "email",
  phone: "telephone",
  company: "entreprise",
  address: "adresse",
  postal_code: "codePostal",
  city: "ville",
  notes: "notes",
} as const;

const line = z.string().trim().max(300).optional();
const input = {
  first_name: line,
  last_name: line,
  email: line,
  phone: line,
  company: line,
  address: line,
  postal_code: line,
  city: line,
  notes: z.string().max(5000).optional(),
  category: z.enum(["personal", "professional", "family", "other"]).optional(),
};
type Input = { [K in keyof typeof FIELDS]?: string } & { category?: string };

const view = (id: string, data: DocumentData) => ({
  id,
  ...Object.fromEntries(
    Object.entries(FIELDS).map(([name, field]) => [name, data[field] || undefined])
  ),
  category: data.categorie,
});

function toDocument(values: Input): Record<string, string | undefined> {
  if (values.email && !isValidEmail(values.email)) {
    throw new ApiError(`Adresse email invalide : ${values.email}`);
  }
  return {
    ...Object.fromEntries(
      Object.entries(FIELDS).map(([name, field]) => [field, values[name as keyof typeof FIELDS]])
    ),
    categorie: values.category,
  };
}

export const addContactTools: ToolSet = (tool, { uid, kind, anyRecipient }) => {
  tool(
    "search_contacts",
    {
      title: "Chercher un contact",
      description:
        "Contacts du carnet d'adresses WebMail dont la fiche contient tous les mots cherchés. Sans mot, les premiers par ordre alphabétique.",
      kind: "read",
      input: {
        query: z.string().optional().describe("Nom, adresse, société, ville…"),
        limit: z.number().int().min(1).max(200).default(50),
      },
    },
    async ({ query, limit }) => {
      const snap = await contacts().where("userId", "==", uid).get();
      const found = snap.docs
        .filter((d) => includesAll(query, Object.values(FIELDS).map((f) => d.data()[f])))
        .sort((a, b) =>
          `${a.data().nom} ${a.data().prenom}`.localeCompare(
            `${b.data().nom} ${b.data().prenom}`,
            "fr"
          )
        );
      return {
        total: found.length,
        contacts: found.slice(0, limit).map((d) => view(d.id, d.data())),
      };
    }
  );

  // Ajouter un contact contournerait la limite des destinataires.
  if (kind === "key" && !anyRecipient) return;

  tool(
    "create_contact",
    {
      title: "Ajouter un contact",
      description:
        "Ajoute une fiche au carnet d'adresses. Cherche d'abord si la personne y est déjà.",
      kind: "add",
      input,
    },
    async (values) => {
      if (!values.first_name && !values.last_name && !values.company) {
        throw new ApiError("Un nom ou une société est requis");
      }
      const given = toDocument(values);
      const now = Timestamp.now();
      const data = {
        ...Object.fromEntries(Object.values(FIELDS).map((f) => [f, given[f] ?? ""])),
        // La liste des contacts affiche le nom : une société seule en tient lieu.
        nom: given.nom || (given.prenom ? "" : given.entreprise),
        categorie: given.categorie ?? "other",
        userId: uid,
        createdAt: now,
        updatedAt: now,
      };
      const ref = await contacts().add(data);
      return view(ref.id, data);
    }
  );

  tool(
    "update_contact",
    {
      title: "Modifier un contact",
      description:
        "Modifie une fiche du carnet d'adresses. Seuls les champs fournis changent ; un texte vide efface le champ.",
      kind: "change",
      input: { id: z.string(), ...input },
    },
    async ({ id, ...values }) => {
      const ref = contacts().doc(docId(id));
      if ((await ref.get()).data()?.userId !== uid) {
        throw new ApiError("Contact introuvable", 404);
      }
      await ref.update({ ...toDocument(values), updatedAt: Timestamp.now() });
      return view(ref.id, (await ref.get()).data() as DocumentData);
    }
  );
};

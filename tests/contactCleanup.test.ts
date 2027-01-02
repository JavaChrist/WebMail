import { describe, expect, it, vi } from "vitest";

vi.mock("@/config/firebase", () => ({ auth: {}, db: {} }));

import { cleanupLots } from "@/lib/contactCleanup";
import type { Contact } from "@/types/contact";

const contact = (id: string, email: string, fields: Partial<Contact> = {}): Contact => ({
  id,
  nom: id,
  prenom: "",
  email,
  telephone: "",
  categorie: "other",
  ...fields,
});

describe("ménage des contacts", () => {
  const lots = cleanupLots(
    [
      contact("auto", "no-reply@boutique.test"),
      contact("auto-écrit", "no-reply@client.test"),
      contact("auto-classé", "news@client.test", { categorie: "professional" }),
      contact("auto-noté", "news@fournisseur.test", { notes: "Compte 12" }),
      contact("service", "contact@garage.test"),
      contact("enseigne", "garage@garage.test"),
      contact("service-écrit", "Support@Outil.test"),
      contact("inconnu", "camille@exemple.test"),
      contact("double-nu", "lea@exemple.test"),
      contact("double-complet", "LEA@exemple.test", { telephone: "0600000000" }),
      contact("sans-adresse", ""),
      contact("sans-adresse-2", ""),
    ],
    new Set(["no-reply@client.test", "support@outil.test", "lea@exemple.test"])
  );
  const ids = (list: Contact[]) => list.map((c) => c.id).sort();

  it("met à l'abri les correspondants et les fiches classées ou complétées", () => {
    expect(ids(lots.kept)).toEqual(
      ["auto-classé", "auto-noté", "auto-écrit", "double-complet", "service-écrit"].sort()
    );
  });

  it("répartit le reste, chaque fiche dans un seul lot", () => {
    expect(ids(lots.automatic)).toEqual(["auto"]);
    expect(ids(lots.services)).toEqual(["enseigne", "service"]);
    expect(ids(lots.unknown)).toEqual(["inconnu", "sans-adresse", "sans-adresse-2"]);
    expect(Object.values(lots).flat()).toHaveLength(12);
  });

  it("garde la fiche la plus complète d'un doublon", () => {
    expect(ids(lots.duplicates)).toEqual(["double-nu"]);
  });
});

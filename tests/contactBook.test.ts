import { describe, expect, it, vi } from "vitest";

vi.mock("@/config/firebase", () => ({ auth: {}, db: {} }));

import type { Contact } from "@/types/contact";
import {
  displayName,
  initials,
  inView,
  isAutomatic,
  matchesSearch,
  siteOf,
  toEntries,
} from "@/lib/contactBook";

const contact = (fields: Partial<Contact>): Contact => ({
  nom: "",
  prenom: "",
  email: "",
  telephone: "",
  categorie: "other",
  ...fields,
});

describe("carnet d'adresses", () => {
  it.each([
    "no-reply@boutique.test",
    "noreply+cd10@boutique.test",
    "no-reply-Xy12@mail.boutique.test",
    "nepasrepondre1@assurance.test",
    "ne-pas-repondre@assurance.test",
    "donotreply@boutique.test",
    "Newsletter-fr@outil.test",
    "invoice+statements+acct_1@paiement.test",
    "hello@news.boutique.test",
    "offres@e.boutique.test",
    "failed-payments+acct_1@stripe.com",
    "order-update@boutique.test",
    "google-noreply@outil.test",
    "abc_at_boutique@privaterelay.appleid.com",
  ])("reconnaît un envoi automatique : %s", (email) => {
    expect(isAutomatic(contact({ email }))).toBe(true);
  });

  it.each([
    "camille.roussel@exemple.test",
    "contact@atelier.test",
    "info@garage.test",
    "newson@exemple.test",
    "arnold@exemple.test",
    "nora.reply@exemple.test",
    "lea@mail.com",
    "",
  ])("garde une personne : « %s »", (email) => {
    expect(isAutomatic(contact({ email }))).toBe(false);
  });

  it("une fiche classée ou avec un téléphone n'est jamais automatique", () => {
    const email = "no-reply@boutique.test";
    expect(isAutomatic(contact({ email, categorie: "professional" }))).toBe(false);
    expect(isAutomatic(contact({ email, telephone: "0600000000" }))).toBe(false);
    expect(inView(contact({ email }), "automatic")).toBe(true);
    expect(inView(contact({ email }), "people")).toBe(false);
    expect(inView(contact({ email }), "other")).toBe(true);
  });

  it("remplace un nom illisible par l'adresse", () => {
    const c = contact({ nom: ".", prenom: ".", email: "admin@atelier.test" });
    expect(displayName(c, "first")).toBe("admin@atelier.test");
    expect(displayName(contact({}), "first")).toBe("Sans nom");
  });

  it("donne les initiales sans se fier aux symboles", () => {
    expect(initials("Camille Roussel")).toBe("CR");
    expect(initials("[boutique]")).toBe("BO");
    expect(initials("★")).toBe("?");
  });

  it("cherche tous les mots, sans accents", () => {
    const c = contact({ prenom: "Élodie", nom: "Martin", ville: "Nîmes" });
    expect(matchesSearch(c, "elodie nimes")).toBe(true);
    expect(matchesSearch(c, "elodie paris")).toBe(false);
  });

  it("regroupe les mêmes noms et classe de A à Z, symboles à la fin", () => {
    const entries = toEntries(
      [
        contact({ id: "1", nom: "123 Encre", email: "a@x.test" }),
        contact({ id: "2", nom: "Zoé", email: "z@x.test" }),
        contact({ id: "3", nom: "Boutique", email: "b1@x.test" }),
        contact({ id: "4", nom: "« Écho »", email: "e@x.test" }),
        contact({ id: "5", nom: "BOUTIQUE ", email: "b2@x.test" }),
      ],
      "first"
    );
    expect(entries.map((e) => [e.section, e.name, e.contacts.length])).toEqual([
      ["B", "Boutique", 2],
      ["E", "« Écho »", 1],
      ["Z", "Zoé", 1],
      ["#", "123 Encre", 1],
    ]);
  });

  it("ramène une adresse au site de l'enseigne", () => {
    expect(siteOf("a@mail.boutique.test")).toBe("boutique.test");
    expect(siteOf("a@moncompte.agence.gouv.fr")).toBe("agence.gouv.fr");
    expect(siteOf("")).toBe("");
  });

  it("classe par site ou par ville, dans les deux sens, les fiches vides à la fin", () => {
    const list = [
      contact({ nom: "Alpha", email: "a@z.test", ville: "Paris" }),
      contact({ nom: "Alpha", email: "a@mail.b.test", ville: "Albi" }),
      contact({ nom: "Beta", email: "b@b.test" }),
    ];
    const rows = (...args: [("site" | "city")?, boolean?]) =>
      toEntries(list, "first", ...args).map((e) => `${e.section}:${e.name}`);
    expect(rows("site")).toEqual(["b.test:Alpha", "b.test:Beta", "z.test:Alpha"]);
    expect(rows("city", true)).toEqual(["Paris:Alpha", "Albi:Alpha", "Sans ville:Beta"]);
  });
});

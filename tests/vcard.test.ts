import { describe, expect, it } from "vitest";
import { contactsToVcf, parseVcf } from "@/lib/vcard";
import type { Contact } from "@/types/contact";

const contact: Contact = {
  nom: "D'Été; fils",
  prenom: "Zoé",
  email: "zoe@x.fr",
  telephone: "+33 6 00 00 00 00",
  entreprise: "Café, Thé & Cie",
  adresse: "12 rue du Bac",
  codePostal: "75007",
  ville: "Paris",
  notes: `Ligne 1\nLigne 2 ${"é".repeat(80)}`,
  categorie: "other",
};

describe("vCard", () => {
  it("relit exactement ce qui a été exporté", () => {
    const vcf = contactsToVcf([contact, { ...contact, nom: "Autre" }]);
    expect(parseVcf(vcf)).toEqual([contact, { ...contact, nom: "Autre" }]);
    const longest = Math.max(...vcf.split("\r\n").map((l) => Buffer.byteLength(l)));
    expect(longest).toBeLessThanOrEqual(75);
  });

  it("garde la catégorie, et ignore celles des autres logiciels", () => {
    const pro: Contact = { ...contact, categorie: "professional" };
    expect(parseVcf(contactsToVcf([pro]))).toEqual([pro]);
    const [other] = parseVcf("BEGIN:VCARD\nFN:A\nCATEGORIES:myContacts\nEND:VCARD");
    expect(other.categorie).toBe("other");
  });

  it("lit les exports Google, Apple et Outlook", () => {
    const [google, outlook] = parseVcf(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:Jean Dupont",
        "N:Dupont;Jean;;;",
        "item1.EMAIL;TYPE=INTERNET:jean@x.fr",
        "EMAIL;TYPE=WORK:autre@x.fr",
        "TEL;TYPE=CELL:0600000000",
        "ADR;TYPE=HOME:;;1 rue A;Lyon;;69000;France",
        "END:VCARD",
        "BEGIN:VCARD",
        "VERSION:2.1",
        "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Andr=C3=A9;L=",
        "=C3=A9a",
        "END:VCARD",
      ].join("\r\n")
    );
    expect(google).toMatchObject({
      nom: "Dupont",
      prenom: "Jean",
      email: "jean@x.fr",
      telephone: "0600000000",
      adresse: "1 rue A",
      ville: "Lyon",
      codePostal: "69000",
    });
    expect(outlook).toMatchObject({ nom: "André", prenom: "Léa" });
  });

  it("donne un nom aux fiches qui n'en ont pas et ignore les fiches vides", () => {
    const cards = parseVcf(
      "BEGIN:VCARD\nORG:ACME\nEND:VCARD\nBEGIN:VCARD\nVERSION:3.0\nEND:VCARD\n"
    );
    expect(cards.map((c) => c.nom)).toEqual(["ACME"]);
  });
});

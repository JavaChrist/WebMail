import { describe, expect, it, vi } from "vitest";

vi.mock("@/config/firebase", () => ({ auth: {}, db: {} }));

import { contactFromAddress, contactName, mapUrl } from "@/lib/contacts";

describe("contacts", () => {
  it("affiche le nom dans l'ordre choisi", () => {
    const c = { prenom: "Camille", nom: "Roussel" };
    expect(contactName(c, "first")).toBe("Camille Roussel");
    expect(contactName(c, "last")).toBe("Roussel Camille");
    expect(contactName(c, "lastComma")).toBe("Roussel, Camille");
    expect(contactName({ prenom: "", nom: "Roussel" }, "lastComma")).toBe("Roussel");
  });

  it("crée un contact depuis un destinataire", () => {
    expect(contactFromAddress({ email: "c@x.fr", name: "Camille de la Tour" })).toMatchObject({
      prenom: "Camille",
      nom: "de la Tour",
      email: "c@x.fr",
    });
    expect(contactFromAddress({ email: "info@x.fr" })).toMatchObject({ prenom: "", nom: "info" });
  });

  it("ouvre la carte choisie, ou aucune", () => {
    const c = { adresse: "1 rue Neuve", codePostal: "75001", ville: "Paris" };
    expect(mapUrl(c, "osm")).toBe(
      "https://www.openstreetmap.org/search?query=1%20rue%20Neuve%2C%2075001%20Paris"
    );
    expect(mapUrl(c, "none")).toBeNull();
    expect(mapUrl({}, "google")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { birthdayLabel, nextBirthdays, readBirthday, writeBirthday } from "@/lib/birthdays";
import { contactsToVcf, parseVcf } from "@/lib/vcard";
import type { Contact } from "@/types/contact";

const person = (nom: string, anniversaire?: string): Contact => ({
  nom,
  prenom: "",
  email: "",
  telephone: "",
  categorie: "other",
  anniversaire,
});

describe("anniversaires", () => {
  it("lit les écritures des autres carnets", () => {
    const read = (text: string) => {
      const parts = readBirthday(text);
      return parts && writeBirthday(parts);
    };
    expect(read("1985-04-12")).toBe("1985-04-12");
    expect(read("19850412")).toBe("1985-04-12");
    expect(read("1985-04-12T00:00:00Z")).toBe("1985-04-12");
    expect(read("--0412")).toBe("--04-12");
    expect(read("--04-12")).toBe("--04-12");
    expect(read("1604-04-12")).toBe("--04-12");
    expect(read("1985-02-30")).toBeNull();
    expect(read("2023-02-29")).toBeNull();
    expect(read("avril")).toBeNull();
    expect(readBirthday(undefined)).toBeNull();
  });

  it("écrit la date avec ou sans l'année", () => {
    expect(birthdayLabel("1985-04-12")).toBe("12 avril 1985");
    expect(birthdayLabel("--02-29")).toBe("29 février");
    expect(birthdayLabel("")).toBe("");
  });

  it("passe d'un carnet à l'autre", () => {
    const list = [person("A", "1985-04-12"), person("B", "--02-29")];
    expect(parseVcf(contactsToVcf(list)).map((c) => c.anniversaire)).toEqual([
      "1985-04-12",
      "--02-29",
    ]);
  });

  it("donne ceux des 12 prochaines semaines, le plus proche d'abord", () => {
    const now = new Date(2026, 11, 30, 18);
    const list = nextBirthdays(
      [
        person("Loin", "1990-06-01"),
        person("Février", "--02-29"),
        person("Hier", "1990-12-29"),
        person("Janvier", "1990-01-02"),
        person("Jour même", "2000-12-30"),
        person("Sans date"),
      ],
      now
    );
    expect(list.map((b) => [b.contact.nom, b.inDays, b.age])).toEqual([
      ["Jour même", 0, 26],
      ["Janvier", 3, 37],
      ["Février", 60, null],
    ]);
  });
});

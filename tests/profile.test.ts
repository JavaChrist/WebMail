import { describe, expect, it } from "vitest";
import { fullName, initials } from "@/lib/profile";
import { DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";

const read = (profile: unknown) => mergeSettings(DEFAULT_SETTINGS, { profile }).profile;

describe("profil", () => {
  it("garde les coordonnées, bornées, et permet de les effacer", () => {
    const saved = mergeSettings(DEFAULT_SETTINGS, { profile: { firstName: "Alex", phone: 12 } });
    expect(saved.profile.firstName).toBe("Alex");
    expect(saved.profile.phone).toBe("");
    expect(read({ city: "x".repeat(500) }).city).toHaveLength(100);
    expect(mergeSettings(saved, { profile: { firstName: "" } }).profile.firstName).toBe("");
  });

  it("n'accepte qu'une petite photo JPEG", () => {
    const photo = "data:image/jpeg;base64,/9j/4AAQ==";
    expect(read({ photo }).photo).toBe(photo);
    expect(read({ photo: "https://exemple.fr/a.jpg" }).photo).toBe("");
    expect(read({ photo: "data:image/svg+xml;base64,AAAA" }).photo).toBe("");
    expect(read({ photo: `data:image/jpeg;base64,${"A".repeat(90_000)}` }).photo).toBe("");
  });

  it("compose le nom et les initiales", () => {
    expect(fullName({ firstName: "Alex", lastName: "" })).toBe("Alex");
    expect(initials({ firstName: "élise", lastName: "Martin" })).toBe("ÉM");
  });
});

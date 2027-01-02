import CryptoJS from "crypto-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptPassword,
  encryptPassword,
  isLegacyCiphertext,
} from "@/lib/mail/crypto";

vi.mock("@/config/firebase-admin", () => ({ adminAuth: {}, adminDb: {} }));

const LEGACY = "ancienne-cle-publique-de-test";

describe("mots de passe des comptes mail", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("chiffre avec la clé serveur et relit la valeur exacte", () => {
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    const secret = " mot de passe é€ ";
    const stored = encryptPassword(secret);
    expect(stored).not.toContain(secret.trim());
    expect(encryptPassword(secret)).not.toBe(stored);
    expect(decryptPassword(stored)).toBe(secret);
  });

  it("refuse une valeur modifiée ou une autre clé", () => {
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    const stored = encryptPassword("secret");
    const parts = stored.split(":");
    parts[3] = Buffer.from("autre!").toString("base64");
    expect(() => decryptPassword(parts.join(":"))).toThrow();
    vi.stubEnv("ENCRYPTION_KEY", "une-toute-autre-cle-de-test-longue");
    expect(() => decryptPassword(stored)).toThrow();
  });

  it("refuse d'enregistrer un mot de passe sans aucune clé", () => {
    vi.stubEnv("ENCRYPTION_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", "");
    expect(() => encryptPassword("secret")).toThrow();
  });

  it("reste lisible par l'ancienne version tant que la clé serveur manque", () => {
    vi.stubEnv("ENCRYPTION_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", LEGACY);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const stored = encryptPassword("secret");
    expect(isLegacyCiphertext(stored)).toBe(true);
    expect(CryptoJS.AES.decrypt(stored, LEGACY).toString(CryptoJS.enc.Utf8)).toBe("secret");
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    expect(decryptPassword(stored)).toBe("secret");
    expect(isLegacyCiphertext(encryptPassword("secret"))).toBe(false);
  });

  it("relit encore les anciens mots de passe pour les migrer", () => {
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", LEGACY);
    const old = CryptoJS.AES.encrypt("secret", LEGACY).toString();
    expect(isLegacyCiphertext(old)).toBe(true);
    expect(decryptPassword(old)).toBe("secret");
  });

  it("ne prend pas le résultat d'une mauvaise clé pour un mot de passe", () => {
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", LEGACY);
    for (let i = 0; i < 2000; i++) {
      const old = CryptoJS.AES.encrypt("secret é", LEGACY).toString();
      expect(decryptPassword(old)).toBe("secret é");
    }
  });
});

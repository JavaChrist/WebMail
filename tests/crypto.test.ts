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

  it("ne chiffre jamais sans clé serveur", () => {
    vi.stubEnv("ENCRYPTION_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", LEGACY);
    expect(() => encryptPassword("secret")).toThrow();
  });

  it("relit encore les anciens mots de passe pour les migrer", () => {
    vi.stubEnv("ENCRYPTION_KEY", "cle-serveur-de-test-assez-longue");
    vi.stubEnv("NEXT_PUBLIC_ENCRYPTION_KEY", LEGACY);
    const old = CryptoJS.AES.encrypt("secret", LEGACY).toString();
    expect(isLegacyCiphertext(old)).toBe(true);
    expect(decryptPassword(old)).toBe("secret");
  });
});

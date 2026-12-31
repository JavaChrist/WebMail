import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import CryptoJS from "crypto-js";
import { ApiError } from "./apiAuth";

/**
 * Chiffrement des mots de passe de messagerie — CÔTÉ SERVEUR UNIQUEMENT.
 *
 * Format courant : `v2:<iv>:<tag>:<données>` (AES-256-GCM, clé dérivée de
 * `ENCRYPTION_KEY`). La clé ne doit JAMAIS être exposée via `NEXT_PUBLIC_*`.
 *
 * Les anciens mots de passe (CryptoJS, clé publique) restent lisibles et sont
 * rechiffrés automatiquement au premier usage (cf. `accountAccess.ts`).
 */
const PREFIX = "v2:";

function serverKey(): Buffer | null {
  const secret = process.env.ENCRYPTION_KEY;
  return secret ? createHash("sha256").update(secret, "utf8").digest() : null;
}

export function hasServerKey(): boolean {
  return serverKey() !== null;
}

/** Vrai si le mot de passe est encore chiffré avec l'ancien format. */
export function isLegacyCiphertext(encrypted: string): boolean {
  return !encrypted.startsWith(PREFIX);
}

/**
 * Sans `ENCRYPTION_KEY`, garde le format de l'ancienne version tant que sa clé
 * est présente : pendant la transition, les deux versions partagent la base et
 * doivent lire les mêmes comptes. Le rechiffrement se fait dès que la clé
 * serveur existe.
 */
export function encryptPassword(password: string): string {
  const key = serverKey();
  const legacyKey = process.env.NEXT_PUBLIC_ENCRYPTION_KEY;
  if (!key && legacyKey) {
    console.warn("ENCRYPTION_KEY absente : mot de passe enregistré à l'ancien format");
    return CryptoJS.AES.encrypt(password, legacyKey).toString();
  }
  if (!key) {
    throw new ApiError(
      "Chiffrement non configuré : la variable serveur ENCRYPTION_KEY est absente",
      503
    );
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return (
    PREFIX +
    [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(":")
  );
}

function decryptLegacy(encrypted: string): string | null {
  const keys = [
    process.env.ENCRYPTION_KEY,
    process.env.LEGACY_ENCRYPTION_KEY,
    process.env.NEXT_PUBLIC_ENCRYPTION_KEY,
  ];
  for (const key of keys) {
    if (!key) continue;
    try {
      const value = CryptoJS.AES.decrypt(encrypted, key).toString(
        CryptoJS.enc.Utf8
      );
      if (value) return value;
    } catch {
      /* mauvaise clé : on essaie la suivante */
    }
  }
  return null;
}

export function decryptPassword(encrypted: string): string {
  if (isLegacyCiphertext(encrypted)) {
    const value = decryptLegacy(encrypted);
    if (value) return value;
  } else {
    const key = serverKey();
    const [iv, tag, data] = encrypted
      .slice(PREFIX.length)
      .split(":")
      .map((p) => Buffer.from(p, "base64"));
    if (key && iv && tag && data) {
      try {
        const decipher = createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(data),
          decipher.final(),
        ]).toString("utf8");
      } catch {
        /* clé différente ou donnée altérée */
      }
    }
  }
  throw new ApiError(
    "Mot de passe du compte illisible : ressaisissez-le dans « Comptes email »",
    409
  );
}

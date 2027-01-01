import { createHash, createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { ApiError } from "@/lib/mail/apiAuth";

/**
 * Jetons des assistants. Chacun porte l'identifiant de sa connexion et une
 * empreinte tirée de `ENCRYPTION_KEY` : la base ne contient aucun secret. Le
 * serveur relit la connexion à chaque appel, la couper suffit donc à les annuler.
 */
const PREFIX = { access: "wma", refresh: "wmr", key: "wmk" } as const;
export type TokenKind = keyof typeof PREFIX;

export interface TokenClaims {
  kind: TokenKind;
  grantId: string;
  /** Accès : fin de validité en secondes ; renouvellement : numéro ; clé : 0. */
  value: number;
}

function secretKey(): Buffer {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new ApiError("Connecteur indisponible : ENCRYPTION_KEY est absente", 503);
  return Buffer.from(hkdfSync("sha256", secret, "", "webmail connector v1", 32));
}

const mac = ({ kind, grantId, value }: TokenClaims, resource: string) =>
  createHmac("sha256", secretKey())
    .update(JSON.stringify([kind, grantId, value, resource]))
    .digest();

export function signToken(claims: TokenClaims, resource: string): string {
  return `${PREFIX[claims.kind]}_${claims.grantId}.${claims.value}.${mac(claims, resource).toString("base64url")}`;
}

/** `null` si le jeton est inconnu, altéré ou fait pour une autre adresse. */
export function readToken(token: string, resource: string): TokenClaims | null {
  const match = /^(wma|wmr|wmk)_([A-Za-z0-9]{1,64})\.(\d{1,12})\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const kind = (Object.keys(PREFIX) as TokenKind[]).find((k) => PREFIX[k] === match[1]);
  if (!kind) return null;
  const claims = { kind, grantId: match[2], value: Number(match[3]) };
  const given = Buffer.from(match[4], "base64url");
  const expected = mac(claims, resource);
  return given.length === expected.length && timingSafeEqual(given, expected) ? claims : null;
}

/** Empreinte que la base seule ne permet pas de retrouver (adresses, contenus). */
export const fingerprint = (...parts: string[]) =>
  createHmac("sha256", secretKey()).update(JSON.stringify(parts)).digest("base64url");

export const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("base64url");

import { randomBytes } from "node:crypto";
import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/config/firebase-admin";
import { ApiError, isAllowed } from "@/lib/mail/apiAuth";
import type { AuthorizeRequest } from "./authorizeRequest";
import { OAuthError } from "./http";
import { toParis } from "./dates";
import {
  readRights,
  type Access,
  type Connection,
  type ConnectionKind,
  type Right,
} from "./rights";
import { readToken, sha256, signToken } from "./tokens";

/** Réservés au serveur : `firestore.rules` en refuse l'accès au navigateur. */
const grants = () => adminDb.collection("connectorGrants");
const codes = () => adminDb.collection("connectorCodes");

const CODE_TTL_MS = 2 * 60_000;
const ACCESS_TTL_S = 3600;
/** Une connexion inutilisée aussi longtemps doit être refaite. */
const IDLE_MS = 90 * 86_400_000;
/** L'assistant peut redemander un renouvellement dont la réponse s'est perdue. */
const REFRESH_GRACE_MS = 60_000;
/** Dernière utilisation et état du compte : relus au plus une fois par heure. */
const RECHECK_MS = 3_600_000;
const MAX_CONNECTIONS = 20;

const millis = (value: unknown) => (value instanceof Timestamp ? value.toMillis() : 0);
const lastSeen = (data: DocumentData) => millis(data.lastUsedAt) || millis(data.createdAt);
const kindOf = (data: DocumentData): ConnectionKind => (data.kind === "key" ? "key" : "oauth");
const isIdle = (data: DocumentData) =>
  kindOf(data) === "oauth" && Date.now() - lastSeen(data) > IDLE_MS;

/** Accès enregistrés. Sans choix enregistré, un assistant personnel n'a aucune boîte. */
function accessOf(data: DocumentData): Access {
  const kind = kindOf(data);
  return {
    rights: readRights(data.rights, kind),
    mailboxes: kind === "key" ? (Array.isArray(data.mailboxes) ? data.mailboxes : []) : null,
    anyRecipient: kind === "key" && data.anyRecipient === true,
  };
}

/** Code à usage unique, remis à l'assistant par l'écran d'autorisation. */
export async function createCode(
  uid: string,
  request: AuthorizeRequest,
  rights: Right[],
  resource: string
): Promise<string> {
  // Les codes jamais échangés ne s'accumulent pas.
  const old = await codes().where("userId", "==", uid).get();
  await Promise.all(
    old.docs.filter((d) => millis(d.data().expiresAt) < Date.now()).map((d) => d.ref.delete())
  );
  const code = randomBytes(32).toString("base64url");
  await codes()
    .doc(sha256(code))
    .set({
      userId: uid,
      name: request.clientName,
      clientId: request.clientId,
      redirectUri: request.redirectUri,
      challenge: request.challenge,
      rights,
      resource,
      expiresAt: Timestamp.fromMillis(Date.now() + CODE_TTL_MS),
    });
  return code;
}

function answer(grantId: string, generation: number, rights: Right[], resource: string) {
  const expires = Math.floor(Date.now() / 1000) + ACCESS_TTL_S;
  return {
    access_token: signToken({ kind: "access", grantId, value: expires }, resource),
    token_type: "Bearer",
    expires_in: ACCESS_TTL_S,
    refresh_token: signToken({ kind: "refresh", grantId, value: generation }, resource),
    scope: rights.join(" "),
  };
}

async function newGrant(
  uid: string,
  fields: { name: string; kind: ConnectionKind; rights: Right[]; clientId?: string }
) {
  const mine = await grants().where("userId", "==", uid).get();
  const idle = mine.docs.filter((d) => isIdle(d.data()));
  await Promise.all(idle.map((d) => d.ref.delete()));
  if (mine.size - idle.length >= MAX_CONNECTIONS) {
    throw new ApiError(
      `${MAX_CONNECTIONS} assistants connectés au maximum : déconnectez-en un dans les réglages`
    );
  }
  return grants().add({
    userId: uid,
    ...fields,
    generation: 1,
    createdAt: Timestamp.now(),
    lastUsedAt: null,
  });
}

/** Échange le code contre des jetons. Un code ne sert qu'une fois, même refusé. */
export async function exchangeCode(form: URLSearchParams, resource: string) {
  const ref = codes().doc(sha256(form.get("code") ?? ""));
  const data = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) tx.delete(ref);
    return snap.data();
  });
  if (
    !data ||
    millis(data.expiresAt) < Date.now() ||
    data.resource !== resource ||
    data.clientId !== form.get("client_id") ||
    data.redirectUri !== form.get("redirect_uri") ||
    data.challenge !== sha256(form.get("code_verifier") ?? "")
  ) {
    throw new OAuthError("invalid_grant", "Authorization code is invalid or expired");
  }
  const rights = readRights(data.rights);
  const { id } = await newGrant(data.userId, {
    name: data.name,
    kind: "oauth",
    rights,
    clientId: data.clientId,
  });
  return answer(id, 1, rights, resource);
}

/**
 * Renouvelle les jetons. Le jeton de renouvellement change à chaque fois ; en
 * revoir un ancien signale une copie : la connexion est alors coupée.
 */
export async function refreshTokens(form: URLSearchParams, resource: string) {
  const claims = readToken(form.get("refresh_token") ?? "", resource);
  const invalid = new OAuthError("invalid_grant", "Refresh token is invalid or revoked");
  if (claims?.kind !== "refresh") throw invalid;
  const ref = grants().doc(claims.grantId);
  const result = await adminDb.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data || data.clientId !== form.get("client_id")) return null;
    const rights = readRights(data.rights);
    if (isIdle(data)) {
      tx.delete(ref);
      return null;
    }
    if (claims.value === data.generation) {
      const generation = data.generation + 1;
      tx.update(ref, { generation, rotatedAt: Timestamp.now() });
      return { generation, rights };
    }
    const lost =
      claims.value === data.generation - 1 &&
      Date.now() - millis(data.rotatedAt) < REFRESH_GRACE_MS;
    if (lost) return { generation: data.generation as number, rights };
    tx.delete(ref);
    return null;
  });
  if (!result) throw invalid;
  return answer(claims.grantId, result.generation, result.rights, resource);
}

export interface Caller extends Access {
  uid: string;
  grantId: string;
  name: string;
  kind: ConnectionKind;
}

/** Assistant qui présente ce jeton, ou `null` s'il doit se reconnecter. */
export async function authenticate(token: string, resource: string): Promise<Caller | null> {
  const claims = readToken(token, resource);
  if (!claims || claims.kind === "refresh") return null;
  if (claims.kind === "access" && claims.value * 1000 < Date.now()) return null;
  const ref = grants().doc(claims.grantId);
  const data = (await ref.get()).data();
  if (!data || (kindOf(data) === "key") !== (claims.kind === "key") || isIdle(data)) return null;

  if (Date.now() - millis(data.lastUsedAt) > RECHECK_MS) {
    const user = await adminAuth.getUser(data.userId).catch((error) => {
      if (error?.code === "auth/user-not-found") return null;
      throw error;
    });
    if (!user || user.disabled || !isAllowed(user.email)) return null;
    await ref.update({ lastUsedAt: Timestamp.now() });
  }
  return {
    uid: data.userId,
    grantId: claims.grantId,
    name: data.name,
    kind: kindOf(data),
    ...accessOf(data),
  };
}

export async function listConnections(uid: string): Promise<Connection[]> {
  const snap = await grants().where("userId", "==", uid).get();
  return snap.docs
    .filter((d) => !isIdle(d.data()))
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name),
        kind: kindOf(data),
        ...accessOf(data),
        createdAt: millis(data.createdAt),
        lastUsedAt: millis(data.lastUsedAt) || null,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Crée l'accès d'un assistant personnel. Sa clé n'est montrée qu'une fois. */
export async function createKey(uid: string, name: unknown, resource: string): Promise<string> {
  const label = typeof name === "string" ? name.trim().slice(0, 60) : "";
  if (!label) throw new ApiError("Un nom est requis");
  // Ses boîtes et l'envoi s'accordent ensuite, dans les réglages.
  const { id } = await newGrant(uid, { name: label, kind: "key", rights: ["booking"] });
  return signToken({ kind: "key", grantId: id, value: 0 }, resource);
}

async function ownGrant(uid: string, id: unknown) {
  if (typeof id === "string" && /^[A-Za-z0-9]{1,64}$/.test(id)) {
    const ref = grants().doc(id);
    const data = (await ref.get()).data();
    if (data?.userId === uid) return { ref, data };
  }
  throw new ApiError("Assistant introuvable", 404);
}

/** Change les accès d'un assistant personnel, dès son prochain appel. */
export async function setAccess(uid: string, id: unknown, access: Record<string, unknown>) {
  const { ref, data } = await ownGrant(uid, id);
  if (kindOf(data) !== "key") throw new ApiError("Accès non modifiables");
  const wanted: unknown[] = Array.isArray(access.mailboxes) ? access.mailboxes : [];
  const mine = await adminDb.collection("mailAccounts").where("userId", "==", uid).get();
  await ref.update({
    rights: readRights(access.rights, "key"),
    mailboxes: mine.docs.map((d) => d.id).filter((account) => wanted.includes(account)),
    anyRecipient: access.anyRecipient === true,
  });
}

export async function removeConnection(uid: string, id: unknown) {
  await (await ownGrant(uid, id)).ref.delete();
}

/** Compte une action de l'assistant ; lève une fois le plafond du jour atteint. */
export async function spend(grantId: string, action: "sent" | "booked", max: number) {
  const ref = grants().doc(grantId);
  const day = toParis(new Date()).slice(0, 10);
  await adminDb.runTransaction(async (tx) => {
    const today = (await tx.get(ref)).data()?.today;
    const counts = today?.day === day ? today : { day };
    const count = counts[action] ?? 0;
    if (count >= max) throw new ApiError(`Plafond du jour atteint (${max}), réessayez demain`, 429);
    tx.update(ref, { today: { ...counts, [action]: count + 1 } });
  });
}

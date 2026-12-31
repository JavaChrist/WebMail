import type { SignatureData } from "@/types/mail";

/** Signatures et modèles de message, enregistrés par /api/mail/snippets. */
export type SnippetKind = "signature" | "template";

export interface Snippet {
  id: string;
  kind: SnippetKind;
  name: string;
  html: string;
  /** Signature : au-dessus ou au-dessous du message cité dans une réponse. */
  position: "above" | "below";
  /** Modèle : objet proposé. */
  subject: string;
  /** Signature faite avec l'assistant : ses champs, pour la modifier ensuite. */
  data: SignatureData | null;
}
export type SnippetInput = Omit<Snippet, "id"> & { id?: string };

/** Signature d'une boîte pour un nouveau message et pour une réponse ("" : aucune). */
export interface SignatureChoice {
  compose: string;
  reply: string;
}
export type SignatureDefaults = Record<string, SignatureChoice>;

export const NO_SIGNATURE: SignatureChoice = { compose: "", reply: "" };
export const MAX_SNIPPETS = 60;
/** Un document Firestore est limité à 1 Mo, images comprises. */
export const MAX_SNIPPET_CHARS = 700_000;

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Contrôle une signature ou un modèle reçu du navigateur. */
export function readSnippet(value: unknown): Omit<Snippet, "id"> | string {
  if (!value || typeof value !== "object") return "Contenu invalide";
  const v = value as Record<string, unknown>;
  const name = text(v.name).trim().slice(0, 120);
  if (!name) return "Un nom est requis";
  const data =
    v.data && typeof v.data === "object" && !Array.isArray(v.data)
      ? (v.data as SignatureData)
      : null;
  const html = text(v.html);
  if (html.length + (data ? JSON.stringify(data).length : 0) > MAX_SNIPPET_CHARS) {
    return "Contenu trop volumineux : réduisez les images";
  }
  return {
    kind: v.kind === "template" ? "template" : "signature",
    name,
    html,
    position: v.position === "above" ? "above" : "below",
    subject: text(v.subject).trim().slice(0, 500),
    data,
  };
}

/** Ne garde que des choix de signature bien formés. */
export function readDefaults(value: unknown): SignatureDefaults {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, Partial<SignatureChoice> | null>)
      .slice(0, 100)
      .map(([id, choice]) => [
        id,
        { compose: text(choice?.compose), reply: text(choice?.reply) },
      ])
  );
}

interface OldAccount {
  id: string;
  displayName: string;
  signature: string;
  signatureData: SignatureData | null;
}

/** Reprend les signatures d'avant, rangées une par boîte. */
export function migrateSignatures(accounts: OldAccount[]) {
  const snippets: Snippet[] = [];
  const defaults: SignatureDefaults = {};
  for (const account of accounts) {
    if (!account.signature.trim()) continue;
    let found = snippets.find((s) => s.html === account.signature);
    if (!found) {
      found = {
        id: `boite-${account.id}`,
        kind: "signature",
        name: `Signature ${account.displayName}`.trim().slice(0, 120),
        html: account.signature,
        position: "below",
        subject: "",
        data: account.signatureData,
      };
      snippets.push(found);
    }
    defaults[account.id] = { compose: found.id, reply: found.id };
  }
  return { snippets, defaults };
}

/**
 * Images que les destinataires ne verront pas : adresses réservées à la session
 * d'un webmail (IONOS, par exemple) ou fichiers restés sur un ordinateur.
 */
export function isPrivateImage(src: string): boolean {
  if (/^data:image\//i.test(src)) return false;
  return (
    !/^https?:\/\//i.test(src) ||
    /\/(api|ajax)\/image\b|[?&](session|token)=|^https?:\/\/(localhost|127\.)/i.test(src)
  );
}

export function privateImages(html: string): string[] {
  return Array.from(html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
    .map((m) => (m[1] ?? m[2]).replace(/&amp;/g, "&"))
    .filter(isPrivateImage);
}

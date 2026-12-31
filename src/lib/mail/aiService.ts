import { ApiError } from "./apiAuth";

export type AiAction = "translate" | "correct" | "rephrase";

export interface RunAiParams {
  text: string;
  action: AiAction;
  targetLang?: string;
}

/** Taille max du texte accepté (borne le coût). Au-delà : erreur, jamais de coupe silencieuse. */
const MAX_INPUT_CHARS = 15000;
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 8192;

function buildSystemPrompt(action: AiAction, targetLang: string): string {
  switch (action) {
    case "translate":
      return `Tu es un assistant de messagerie. Traduis le texte de l'utilisateur en ${targetLang}. Conserve le sens, le registre et un ton d'e-mail naturel. Réponds UNIQUEMENT avec la traduction, sans aucun commentaire ni guillemets.`;
    case "correct":
      return "Tu es un correcteur. Corrige l'orthographe, la grammaire et la ponctuation du texte SANS changer le sens, la langue ni le style. Réponds UNIQUEMENT avec le texte corrigé, sans commentaire.";
    case "rephrase":
      return "Tu es un assistant de rédaction. Reformule le texte de façon claire, fluide et professionnelle, dans LA MÊME langue que l'original. Conserve le sens. Réponds UNIQUEMENT avec le texte reformulé, sans commentaire.";
  }
}

/** Concatène les blocs `text` de la réponse Anthropic (content est un tableau de blocs). */
function extractText(data: unknown): string {
  const content = (data as { content?: Array<{ type?: string; text?: string }> })
    ?.content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("")
    .trim();
}

/**
 * Encapsule l'appel au fournisseur IA — Anthropic (Claude) via la Messages API,
 * appelée par `fetch` côté serveur (aucune dépendance npm). Lit
 * `ANTHROPIC_API_KEY` et `ANTHROPIC_MODEL`. Abstraction volontaire pour pouvoir
 * changer de fournisseur plus tard.
 */
export async function runAi({
  text,
  action,
  targetLang = "français",
}: RunAiParams): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new ApiError("Assistant IA non configuré (ANTHROPIC_API_KEY manquante)", 503);
  }

  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  if (text.length > MAX_INPUT_CHARS) {
    throw new ApiError(
      `Texte trop long pour l'assistant (${MAX_INPUT_CHARS} caractères maximum)`,
      413
    );
  }

  const res = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: MAX_TOKENS,
      system: buildSystemPrompt(action, targetLang),
      messages: [{ role: "user", content: text }],
    }),
  });

  if (!res.ok) {
    // On ne logge pas le contenu du mail, seulement le statut.
    throw new ApiError(`Erreur du fournisseur IA (${res.status})`, 502);
  }

  const data = await res.json();
  // Une réponse coupée remplacerait le texte de l'utilisateur par un extrait.
  if (data?.stop_reason === "max_tokens") {
    throw new ApiError("Texte trop long : la réponse de l'assistant serait incomplète", 413);
  }
  const result = extractText(data);
  if (!result) {
    throw new ApiError("Réponse IA vide", 502);
  }
  return result;
}

import { apiJson } from "./apiClient";
import {
  applyTranslation,
  collectPassages,
  splitPassage,
  type Passage,
} from "./translationDom";
import { toBatches } from "./translationMarkup";
import { htmlToPlainText } from "./text";
import { correctPassage, mergePieces, type Piece } from "./textDiff";

export type AiAction = "translate" | "correct" | "rephrase";

/** Envois courts : la réponse arrive au fur et à mesure. */
const BATCH_CHARS = 3000;
/** Un très long texte part en envois plus gros, pour en limiter le nombre. */
const MAX_BATCHES = 40;
const BATCH_ITEMS = 40;
/** Peu d'envois à la fois pour suivre l'avancée, sauf si le texte est long. */
const parallel = (batches: number) => (batches > 12 ? 4 : 2);
/** Borne le coût d'un clic (un très long message en compte 20 000 environ). */
export const MAX_CHARS = 60000;

/**
 * Fait traiter des passages et range les réponses dans `answers`, par texte
 * d'origine. Renvoie le motif si le service a échoué.
 */
export async function askAi(
  action: AiAction,
  texts: string[],
  lang: string,
  answers: Map<string, string>,
  {
    active = () => true,
    onStart,
    onProgress,
    batchChars = BATCH_CHARS,
    batchItems = BATCH_ITEMS,
  }: {
    active?: () => boolean;
    onStart?: (batch: string[]) => void;
    onProgress?: () => void;
    batchChars?: number;
    batchItems?: number;
  } = {}
): Promise<string | null> {
  let failure: string | null = null;
  const waiting = [...new Set(texts)].filter((t) => !answers.has(t));
  const total = waiting.reduce((sum, t) => sum + t.length, 0);
  const queue = toBatches(
    waiting,
    Math.max(batchChars, total / MAX_BATCHES),
    Math.max(batchItems, Math.min(BATCH_ITEMS, waiting.length / MAX_BATCHES))
  );
  const worker = async () => {
    for (let batch = queue.shift(); batch && active(); batch = queue.shift()) {
      onStart?.(batch);
      try {
        const { results } = await apiJson<{ results: (string | null)[] }>("/api/mail/ai", {
          action,
          segments: batch,
          targetLang: lang,
        });
        batch.forEach((source, i) => {
          if (results[i]) answers.set(source, results[i]);
        });
        if (active()) onProgress?.();
      } catch (error) {
        failure = error instanceof Error ? error.message : "Erreur de l'assistant IA";
        // Le service ne répond pas : inutile d'insister sur la suite.
        queue.length = 0;
      }
    }
  };
  await Promise.all(Array.from({ length: parallel(queue.length) }, worker));
  return failure;
}

export interface Rewrite {
  action: AiAction;
  /** Texte de départ, pour vérifier qu'il n'a pas changé entre-temps. */
  source: string;
  /** Texte proposé, sans mise en forme. */
  text: string;
  /** Pour une correction : le détail, passage par passage. */
  corrections: Piece[][];
  /** Message final, sans les corrections refusées. */
  finish: (refused: (passage: number, piece: number) => boolean) => string;
}

/** Corrige, reformule ou traduit le texte écrit, en gardant sa mise en forme. */
export async function rewriteHtml(
  source: string,
  action: AiAction,
  lang: string
): Promise<Rewrite> {
  const box = document.createElement("div");
  box.style.display = "none";
  box.innerHTML = source;
  // Dans la page : le découpage a besoin des styles calculés.
  document.body.appendChild(box);
  try {
    const answers = new Map<string, string>();
    const corrected: { passage: Passage; pieces: Piece[] }[] = [];
    /** Renvoie les passages dont les repères sont revenus abîmés. */
    const run = async (passages: Passage[]) => {
      const failure = await askAi(action, passages.map((p) => p.source), lang, answers);
      if (failure) throw new Error(failure);
      return passages.filter((passage) => {
        const answer = answers.get(passage.source);
        if (answer === undefined) {
          throw new Error("L'assistant n'a pas traité tout le texte. Réessayez.");
        }
        if (action !== "correct") return !applyTranslation(passage, answer);
        const pieces = correctPassage(passage.source, answer);
        if (pieces) corrected.push({ passage, pieces });
        return !pieces;
      });
    };
    const passages = collectPassages(box);
    if (!passages.length) throw new Error("Aucun texte à traiter");
    if (passages.reduce((sum, p) => sum + p.source.length, 0) > MAX_CHARS) {
      throw new Error("Ce texte est trop long pour l'assistant");
    }
    const broken = await run(passages);
    if (broken.length && (await run(broken.flatMap(splitPassage))).length) {
      throw new Error("Réponse de l'assistant inutilisable. Réessayez.");
    }
    return {
      action,
      source,
      text: htmlToPlainText(box.innerHTML),
      corrections: corrected.map((c) => c.pieces),
      finish: (refused) => {
        corrected.forEach(({ passage, pieces }, i) =>
          applyTranslation(passage, mergePieces(pieces, (j) => refused(i, j)))
        );
        return box.innerHTML;
      },
    };
  } finally {
    box.remove();
  }
}

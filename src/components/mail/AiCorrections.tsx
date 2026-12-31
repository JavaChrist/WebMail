"use client";

import { readable, shorten, type Piece } from "@/lib/mail/textDiff";

/** Une clé par correction : passage et rang dans le passage. */
export const correctionKeys = (corrections: Piece[][]) =>
  corrections.flatMap((pieces, i) =>
    pieces.flatMap((piece, j) => (typeof piece === "string" ? [] : [`${i}-${j}`]))
  );

/**
 * Corrections proposées, repérées dans le texte. Chacune peut être refusée :
 * l'assistant se trompe parfois. Ce repérage ne va jamais dans le message.
 */
export default function AiCorrections({
  corrections,
  refused,
  onChange,
}: {
  corrections: Piece[][];
  refused: ReadonlySet<string>;
  onChange: (refused: ReadonlySet<string>) => void;
}) {
  const count = correctionKeys(corrections).length;
  if (!count) return <p className="text-sm">Aucune faute trouvée.</p>;

  const toggle = (key: string) => {
    const next = new Set(refused);
    if (!next.delete(key)) next.add(key);
    onChange(next);
  };

  return (
    <>
      <p className="text-sm font-semibold">
        {count > 1 ? `${count} corrections proposées` : "1 correction proposée"}
      </p>
      <p className="mt-0.5 text-xs text-muted">
        Touchez une correction pour la refuser, une seconde fois pour la reprendre.
      </p>
      <ul className="mt-2 flex flex-col gap-2 text-sm leading-7 [overflow-wrap:anywhere]">
        {corrections.map((pieces, i) =>
          pieces.every((piece) => typeof piece === "string") ? null : (
            <li key={i} className="rounded-lg bg-surface px-3 py-2">
              {pieces.map((piece, j) => {
                if (typeof piece === "string") {
                  return (
                    <span key={j}>
                      {shorten(readable(piece), j === 0, j === pieces.length - 1)}
                    </span>
                  );
                }
                const key = `${i}-${j}`;
                const before = readable(piece.before);
                const after = readable(piece.after);
                const off = refused.has(key);
                return (
                  <button
                    key={j}
                    type="button"
                    aria-pressed={!off}
                    aria-label={
                      !before
                        ? `Ajouter « ${after} »`
                        : !after
                          ? `Retirer « ${before} »`
                          : `Remplacer « ${before} » par « ${after} »`
                    }
                    title={off ? "Refusée : toucher pour la reprendre" : "Toucher pour refuser"}
                    onClick={() => toggle(key)}
                    className="inline rounded px-0.5 py-1 text-left hover:bg-subtle"
                  >
                    {before && (
                      <span className={off ? "" : "text-muted line-through"}>{before}</span>
                    )}
                    {before && after && " "}
                    {after && (
                      <span
                        className={
                          off
                            ? "text-muted line-through"
                            : "text-accent-text underline decoration-2 underline-offset-4"
                        }
                      >
                        {after}
                      </span>
                    )}
                  </button>
                );
              })}
            </li>
          )
        )}
      </ul>
    </>
  );
}

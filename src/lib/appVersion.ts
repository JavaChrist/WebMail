/** Version du déploiement (SHA du commit), figée à la build. « dev » hors Vercel. */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";

/** Vrai si le serveur sert une autre version que celle de la page ouverte. */
export function isNewVersion(current: string, latest: unknown): boolean {
  return (
    typeof latest === "string" &&
    latest !== "" &&
    latest !== "dev" &&
    current !== "dev" &&
    latest !== current
  );
}

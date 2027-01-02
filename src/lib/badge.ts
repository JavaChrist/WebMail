/** Nombre de non lus sur l'icône de l'application installée. */

/** Seule la réception compte : un spam non lu n'est pas un message à lire. */
export const countsAsUnread = (folder: { folderType: string }) =>
  folder.folderType === "inbox" || folder.folderType === "custom";

/** Total des boîtes, ou `null` tant que l'une d'elles n'est pas encore comptée. */
export function unreadTotal(
  accountIds: string[],
  counts: Record<string, Record<string, number>>,
  totals: Record<string, number>
): number | null {
  if (accountIds.some((id) => !counts[id])) return null;
  return accountIds.reduce((sum, id) => sum + (totals[id] ?? 0), 0);
}

/** Le système dessine la pastille (forme et couleur) ; zéro l'efface. */
export async function setBadge(count: number) {
  if (!("setAppBadge" in navigator)) return;
  try {
    await (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge());
  } catch {
    /* application non installée ou pastille refusée par le système */
  }
}

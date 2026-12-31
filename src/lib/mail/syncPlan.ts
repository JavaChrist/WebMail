/**
 * Calculs purs de la synchronisation (sans réseau ni base), testés à part.
 *
 * Chaque dossier garde deux repères d'UID :
 *  - `lastSeenUid` : plus haut UID déjà traité (les nouveaux sont au-dessus) ;
 *  - `backfillUid` : l'historique reste à importer SOUS cet UID (0 = terminé).
 */
export interface FolderCursor {
  lastSeenUid: number;
  backfillUid: number;
}

/** Nouveaux messages, du plus ancien au plus récent : rien n'est sauté. */
export function planNew(
  uids: number[],
  lastSeenUid: number,
  limit: number
): number[] {
  return uids
    .filter((u) => u > lastSeenUid)
    .sort((a, b) => a - b)
    .slice(0, limit);
}

/** Tranche d'historique suivante, du plus récent au plus ancien. */
export function planBackfill(
  uids: number[],
  backfillUid: number,
  limit: number
): number[] {
  return uids
    .filter((u) => u < backfillUid)
    .sort((a, b) => b - a)
    .slice(0, limit);
}

export interface LocalState {
  id: string;
  uid: number;
  read: boolean;
  starred: boolean;
}

export interface ServerState {
  seen: boolean;
  flagged: boolean;
}

/** Compare l'état local et l'état serveur d'un dossier. */
export function diffFolder(
  local: LocalState[],
  server: Map<number, ServerState>,
  ignoreRead: boolean
): { gone: LocalState[]; changed: { id: string; read: boolean; starred: boolean }[] } {
  const gone: LocalState[] = [];
  const changed: { id: string; read: boolean; starred: boolean }[] = [];
  for (const doc of local) {
    const remote = server.get(doc.uid);
    if (!remote) {
      gone.push(doc);
      continue;
    }
    const read = ignoreRead ? doc.read : remote.seen;
    if (read !== doc.read || remote.flagged !== doc.starred) {
      changed.push({ id: doc.id, read, starred: remote.flagged });
    }
  }
  return { gone, changed };
}

/**
 * Délai avant qu'une boîte en échec soit relevée à nouveau par la tâche
 * planifiée : insister toutes les 5 minutes avec un mauvais mot de passe
 * pourrait faire bloquer la boîte par son hébergeur.
 */
export function nextTryDelay(failures: number): number {
  const minutes = failures < 2 ? 0 : 5 * 2 ** Math.min(failures - 1, 7);
  return Math.min(minutes, 6 * 60) * 60_000;
}

/** Blocs de la page Accueil, rangés comme choisi dans `settings.general.homeBlocks`. */
export const HOME_BLOCKS = {
  unread: "Messages non lus",
  inbox: "Boîte de réception",
  today: "Rendez-vous du jour",
  week: "7 prochains jours",
  tasks: "Tâches à faire",
  birthdays: "Anniversaires",
} as const;
export type HomeBlockType = keyof typeof HOME_BLOCKS;
export const HOME_BLOCK_TYPES = Object.keys(HOME_BLOCKS) as HomeBlockType[];

export interface HomeBlock {
  type: HomeBlockType;
  /** Boîte suivie par un bloc « inbox » ; "" pour toutes. Toujours "" ailleurs. */
  accountId: string;
  /** Nom choisi ; "" pour le nom d'origine. */
  name: string;
  /** Masqué, le bloc garde sa place et ses réglages. */
  hidden: boolean;
}

export const homeBlock = (type: HomeBlockType, accountId = "", name = ""): HomeBlock => ({
  type,
  accountId,
  name,
  hidden: false,
});

/** Un seul bloc par type, et un par boîte pour les boîtes de réception. */
export const blockKey = ({ type, accountId }: HomeBlock) => `${type}:${accountId}`;
export const blockTitle = ({ type, name }: HomeBlock) => name || HOME_BLOCKS[type];

export const MAX_BLOCK_NAME = 60;

/** Contrôle une liste enregistrée ; l'ordre est gardé, c'est celui de l'affichage. */
export function readHomeBlocks(value: unknown): HomeBlock[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const blocks = new Map<string, HomeBlock>();
  for (const item of value.slice(0, 50)) {
    const type = HOME_BLOCK_TYPES.find((t) => t === item?.type);
    if (!type) continue;
    const block = {
      type,
      accountId: type === "inbox" ? text(item.accountId, 100) : "",
      name: text(item.name, MAX_BLOCK_NAME).trim(),
      hidden: item.hidden === true,
    };
    if (!blocks.has(blockKey(block))) blocks.set(blockKey(block), block);
  }
  return [...blocks.values()];
}

/** Échange un bloc avec son voisin visible ; sans effet au bord de la liste. */
export function moveBlock(blocks: HomeBlock[], key: string, step: 1 | -1): HomeBlock[] {
  const visible = blocks.filter((b) => !b.hidden);
  const at = visible.findIndex((b) => blockKey(b) === key);
  const block = visible[at];
  const other = visible[at + step];
  if (!block || !other) return blocks;
  return blocks.map((b) => (b === block ? other : b === other ? block : b));
}

/** Les listes de messages sont bien plus hautes que les autres blocs. */
const HEIGHT: Partial<Record<HomeBlockType, number>> = { unread: 3, inbox: 3 };

/** Répartit les blocs sur deux colonnes : chacun va dans la moins remplie. */
export function toColumns(blocks: HomeBlock[]): [HomeBlock[], HomeBlock[]] {
  const columns: [HomeBlock[], HomeBlock[]] = [[], []];
  const filled = [0, 0];
  for (const block of blocks) {
    const side = filled[1] < filled[0] ? 1 : 0;
    columns[side].push(block);
    filled[side] += HEIGHT[block.type] ?? 1;
  }
  return columns;
}

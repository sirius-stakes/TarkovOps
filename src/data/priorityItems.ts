export type PriorityCategory = 'ammo' | 'container' | 'equipment' | 'intel';

export interface PriorityItemDefinition {
  id: string;
  category: PriorityCategory;
  /** Canonical item ids from json.tarkov.dev. */
  matchIds: string[];
  /** Canonical English source names (exact / normalized match). */
  matchNames: string[];
  note: { ja: string; en: string };
}

/**
 * Priority definitions are hand-maintained IDs and canonical English names.
 * Display names are always taken from the live/static item data, never from
 * these hard-coded labels.
 */
export const PRIORITY_ITEMS: PriorityItemDefinition[] = [
  {
    id: 'ammunition-case',
    category: 'container',
    matchIds: ['5aafbde786f774389d0cbc0f'],
    matchNames: ['Ammunition case'],
    note: { ja: '大量の弾薬を1スロットに集約', en: 'Stores bulk ammunition in one slot' },
  },
  {
    id: 'documents-case',
    category: 'container',
    matchIds: ['590c60fc86f77412b13fddcf'],
    matchNames: ['Document case'],
    note: { ja: '鍵・情報アイテムの収納に必須', en: 'Essential for keys and intel items' },
  },
  {
    id: 'injector-case',
    category: 'container',
    matchIds: ['619cbf7d23893217ec30b689'],
    matchNames: ['Injector case'],
    note: { ja: '注射器系アイテムをまとめて携行', en: 'Carry stims in a single slot' },
  },
  {
    id: 'keytool',
    category: 'container',
    matchIds: ['59fafd4b86f7745ca07e1232'],
    matchNames: ['Key tool'],
    note: { ja: '鍵を大量に保持できる重要コンテナ', en: 'High-capacity key container' },
  },
  {
    id: 'ammo-545-pp',
    category: 'ammo',
    matchIds: ['56dff2ced2720bb4668b4567'],
    matchNames: ['5.45x39mm PP gs'],
    note: { ja: '序盤〜中盤の主力弾薬', en: 'Early/mid-game workhorse round' },
  },
  {
    id: 'ammo-556-m856a1',
    category: 'ammo',
    matchIds: ['59e6906286f7746c9f75e847'],
    matchNames: ['5.56x45mm M856A1'],
    note: { ja: '5.56系の中核となる貫通弾', en: 'Core 5.56 penetrating round' },
  },
  {
    id: 'ledx',
    category: 'intel',
    matchIds: ['5c0530ee86f774697952d952'],
    matchNames: ['LEDX Skin Transilluminator'],
    note: { ja: '高価値の医療品・バーター素材', en: 'High-value medical barter item' },
  },
  {
    id: 'gpu',
    category: 'intel',
    matchIds: ['57347ca924597744596b4e71'],
    matchNames: ['Graphics card'],
    note: { ja: 'ビットコインファーム用の高価値品', en: 'High-value bitcoin farm component' },
  },
  {
    id: 'intel-folder',
    category: 'intel',
    matchIds: ['5c12613b86f7743bbe2c3f76'],
    matchNames: ['Intelligence folder'],
    note: { ja: 'タスク・バーターで多用される情報品', en: 'Frequently required intel item' },
  },
  {
    id: 'secure-flash-drive',
    category: 'intel',
    matchIds: ['590c621186f774138d11ea29'],
    matchNames: ['Secure Flash drive'],
    note: { ja: '序盤タスクの代表的なFiR要求品', en: 'Classic early-game FiR requirement' },
  },
];

const PRIORITY_BY_ID = new Map<string, PriorityItemDefinition>();
const PRIORITY_BY_NAME = new Map<string, PriorityItemDefinition>();

function normalizeMatchName(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

for (const item of PRIORITY_ITEMS) {
  for (const id of item.matchIds) {
    PRIORITY_BY_ID.set(id, item);
  }
  for (const name of item.matchNames) {
    PRIORITY_BY_NAME.set(normalizeMatchName(name), item);
  }
}

/** Exact-match lookup by canonical item id. */
export function matchPriorityItemById(
  itemId: string | null | undefined,
): PriorityItemDefinition | null {
  if (!itemId) return null;
  return PRIORITY_BY_ID.get(itemId) ?? null;
}

/** Exact-match lookup by canonical English source name. */
export function matchPriorityItem(
  name: string | null | undefined,
): PriorityItemDefinition | null {
  if (!name) return null;
  return PRIORITY_BY_NAME.get(normalizeMatchName(name)) ?? null;
}

/** Match by id first, then fall back to the canonical English name. */
export function matchPriorityItemRef(
  itemId: string | null | undefined,
  itemName: string | null | undefined,
): PriorityItemDefinition | null {
  return matchPriorityItemById(itemId) ?? matchPriorityItem(itemName);
}

export function isPriorityName(name: string | null | undefined): boolean {
  return matchPriorityItem(name) !== null;
}

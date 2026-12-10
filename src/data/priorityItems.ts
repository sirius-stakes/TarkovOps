import type { Lang } from '../types/tarkov';

export type PriorityCategory = 'ammo' | 'container' | 'equipment' | 'intel';

export interface PriorityItemDefinition {
  id: string;
  label: { ja: string; en: string };
  category: PriorityCategory;
  /** Lower-case match fragments. */
  keywords: string[];
  note: { ja: string; en: string };
}

/**
 * Priority keywords are intentionally hand-maintained: they power the
 * "important unlock" highlighting in the task flow and remain available
 * even when tarkov.dev data is stale or offline.
 */
export const PRIORITY_ITEMS: PriorityItemDefinition[] = [
  {
    id: 'ammunition-case',
    label: { ja: '弾薬ケース', en: 'Ammunition case' },
    category: 'container',
    keywords: ['ammunition case', 'ammo case', '弾薬ケース'],
    note: { ja: '大量の弾薬を1スロットに集約', en: 'Stores bulk ammunition in one slot' },
  },
  {
    id: 'documents-case',
    label: { ja: 'ドキュメントケース', en: 'Documents case' },
    category: 'container',
    keywords: ['documents case', 'docs case', 'ドキュメントケース', '書類ケース'],
    note: { ja: '鍵・情報アイテムの収納に必須', en: 'Essential for keys and intel items' },
  },
  {
    id: 'injector-case',
    label: { ja: 'インジェクターケース', en: 'Injector case' },
    category: 'container',
    keywords: ['injector case', 'インジェクターケース'],
    note: { ja: '注射器系アイテムをまとめて携行', en: 'Carry stims in a single slot' },
  },
  {
    id: 'keytool',
    label: { ja: 'キーツール', en: 'Keytool' },
    category: 'container',
    keywords: ['keytool', 'キーツール'],
    note: { ja: '鍵を大量に保持できる重要コンテナ', en: 'High-capacity key container' },
  },
  {
    id: 'ammo-545-pp',
    label: { ja: '5.45x39mm PP', en: '5.45x39mm PP' },
    category: 'ammo',
    keywords: ['5.45x39mm pp', '5.45x39 mm pp', '5.45 pp'],
    note: { ja: '序盤〜中盤の主力弾薬', en: 'Early/mid-game workhorse round' },
  },
  {
    id: 'ammo-556-m856a1',
    label: { ja: '5.56x45mm M856A1', en: '5.56x45mm M856A1' },
    category: 'ammo',
    keywords: ['m856a1', '5.56x45mm m856a1'],
    note: { ja: '5.56系の中核となる貫通弾', en: 'Core 5.56 penetrating round' },
  },
  {
    id: 'ledx',
    label: { ja: 'LEDX', en: 'LEDX Skin Transilluminator' },
    category: 'intel',
    keywords: ['ledx', 'ledx skin transilluminator'],
    note: { ja: '高価値の医療品・バーター素材', en: 'High-value medical barter item' },
  },
  {
    id: 'gpu',
    label: { ja: 'グラフィックカード', en: 'Graphics card' },
    category: 'intel',
    keywords: ['graphics card', 'gpu', 'グラフィックカード'],
    note: { ja: 'ビットコインファーム用の高価値品', en: 'High-value bitcoin farm component' },
  },
  {
    id: 'intel-folder',
    label: { ja: '情報フォルダ', en: 'Intelligence folder' },
    category: 'intel',
    keywords: ['intelligence folder', '情報フォルダ'],
    note: { ja: 'タスク・バーターで多用される情報品', en: 'Frequently required intel item' },
  },
  {
    id: 'secure-flash-drive',
    label: { ja: 'セキュアフラッシュドライブ', en: 'Secure Flash drive' },
    category: 'intel',
    keywords: ['secure flash drive', 'セキュアフラッシュドライブ'],
    note: { ja: '序盤タスクの代表的なFiR要求品', en: 'Classic early-game FiR requirement' },
  },
];

export function matchPriorityItem(name: string | null | undefined): PriorityItemDefinition | null {
  if (!name) return null;
  const haystack = name.toLowerCase();
  for (const item of PRIORITY_ITEMS) {
    if (item.keywords.some((keyword) => haystack.includes(keyword.toLowerCase()))) {
      return item;
    }
  }
  return null;
}

export function isPriorityName(name: string | null | undefined): boolean {
  return matchPriorityItem(name) !== null;
}

export function priorityLabel(item: PriorityItemDefinition, lang: Lang): string {
  return item.label[lang];
}

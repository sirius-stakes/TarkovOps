import type { Lang, RawAmmo, RawBarter, RawItem, RawTask } from '../types/tarkov';

/**
 * Live sync adapter for json.tarkov.dev.
 *
 * The public JSON endpoints return raw EFT data whose names are translation
 * keys (e.g. `<id> Name`). Per-language companions (`tasks_ja`, `items_ja`,
 * `traders_ja`, `maps_ja`) resolve those keys. This module converts the raw
 * payloads into the slim static shape the normalizer expects, so both the
 * bundled static JSON and a manual sync share one code path.
 */

const API_BASE = 'https://json.tarkov.dev';
const GAME_MODE = 'regular';
const REQUEST_TIMEOUT_MS = 30_000;
const ICON_BASE = 'https://assets.tarkov.dev';

type TranslationMap = Record<string, string>;

interface Envelope {
  data?: unknown;
  translations?: unknown;
  error?: unknown;
}

async function fetchJson(path: string): Promise<Envelope> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}/${GAME_MODE}/${path}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`json.tarkov.dev /${path} responded with HTTP ${response.status}`);
    }
    const payload = (await response.json()) as unknown;
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      throw new Error(`json.tarkov.dev /${path} returned an unexpected payload`);
    }
    const envelope = payload as Envelope;
    if (envelope.error) {
      throw new Error(`json.tarkov.dev /${path} returned an error`);
    }
    return envelope;
  } finally {
    clearTimeout(timer);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asTranslationMap(value: unknown): TranslationMap {
  if (!isRecord(value)) return {};
  const result: TranslationMap = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' && entry.trim().length > 0) result[key] = entry;
  }
  return result;
}

function text(map: TranslationMap, key: unknown, fallback: string): string {
  if (typeof key !== 'string' || key.length === 0) return fallback;
  const value = map[key];
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed.length === 0) return fallback;
  if (trimmed === key || /^[0-9a-f]{24}$/i.test(trimmed)) return fallback;
  return value;
}

function humanize(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) return '';
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function iconLinks(id: string): { iconLink: string; gridImageLink: string } {
  return {
    iconLink: `${ICON_BASE}/${id}-icon.webp`,
    gridImageLink: `${ICON_BASE}/${id}-grid-image.webp`,
  };
}

export interface LiveJsonPayload {
  tasks: RawTask[];
  items: RawItem[];
  barters: RawBarter[];
  ammo: RawAmmo[];
  warnings: string[];
}

export async function fetchLiveJsonDataset(lang: Lang): Promise<LiveJsonPayload> {
  // Item names are kept in English for both UI languages; only task, trader
  // and map text is localized.
  const [tasksEnvelope, tasksTranslation, itemsEnTranslation, tradersTranslation, mapsTranslation, bartersEnvelope] =
    await Promise.all([
      fetchJson('tasks'),
      fetchJson(`tasks_${lang}`),
      fetchJson('items_en'),
      fetchJson(`traders_${lang}`),
      fetchJson(`maps_${lang}`),
      fetchJson('barters'),
    ]);

  if (!isRecord(tasksEnvelope.data) || !isRecord(tasksEnvelope.data.tasks)) {
    throw new Error('Live task payload was missing the tasks map.');
  }
  if (!Array.isArray(bartersEnvelope.data)) {
    throw new Error('Live barter payload was missing the barters array.');
  }

  const rawTasks = tasksEnvelope.data.tasks;
  const rawBarters = bartersEnvelope.data as unknown[];
  const taskNames = asTranslationMap(tasksTranslation.data);
  const itemNames = asTranslationMap(itemsEnTranslation.data);
  const traderNames = asTranslationMap(tradersTranslation.data);
  const mapNames = asTranslationMap(mapsTranslation.data);

  const taskName = (id: string): string => {
    const raw = rawTasks[id];
    if (!isRecord(raw)) return id;
    return text(taskNames, raw.name, humanize(raw.normalizedName) || id);
  };
  const traderName = (id: string): string => text(traderNames, `${id} Nickname`, id);
  const mapName = (id: string): string =>
    text(mapNames, `${id} Name`, humanize(id) || id);
  const itemName = (id: string): string => text(itemNames, `${id} Name`, id);
  const itemShortName = (id: string): string =>
    text(itemNames, `${id} ShortName`, itemName(id));

  // Collect every item referenced by tasks, then add barter ingredients.
  const itemIds = new Set<string>();

  const normalizedTasks: RawTask[] = [];

  for (const [id, rawTask] of Object.entries(rawTasks)) {
    if (!isRecord(rawTask)) continue;
    const taskId = typeof rawTask.id === 'string' ? rawTask.id : id;
    const rawTraderId = typeof rawTask.trader === 'string' ? rawTask.trader : null;
    const rawMapId = typeof rawTask.map === 'string' ? rawTask.map : null;

    const objectives: NonNullable<RawTask['objectives']> = [];
    if (Array.isArray(rawTask.objectives)) {
      for (const [index, objective] of rawTask.objectives.entries()) {
        if (!isRecord(objective)) continue;
        const objectiveItemIds: string[] = [];
        if (Array.isArray(objective.items)) {
          for (const entry of objective.items) {
            if (typeof entry === 'string' && !objectiveItemIds.includes(entry)) {
              objectiveItemIds.push(entry);
              itemIds.add(entry);
            }
          }
        }
        for (const key of ['usingWeapon', 'usingWeaponMods']) {
          const entries = objective[key];
          if (Array.isArray(entries)) {
            for (const entry of entries) {
              if (typeof entry === 'string' && !objectiveItemIds.includes(entry)) {
                objectiveItemIds.push(entry);
                itemIds.add(entry);
              }
            }
          }
        }
        objectives.push({
          id: typeof objective.id === 'string' ? objective.id : `${taskId}-obj-${index}`,
          type: typeof objective.type === 'string' ? objective.type : 'unknown',
          description: text(taskNames, objective.description, ''),
          optional: objective.optional === true,
          itemIds: objectiveItemIds,
          count: typeof objective.count === 'number' ? objective.count : null,
          foundInRaid: objective.foundInRaid === true,
        });
      }
    }

    const rawRewards = isRecord(rawTask.finishRewards) ? rawTask.finishRewards : null;
    const rawUnlocks = rawRewards && Array.isArray(rawRewards.offerUnlock)
      ? rawRewards.offerUnlock
      : [];
    const unlocks: NonNullable<RawTask['unlocks']> = [];
    for (const unlock of rawUnlocks) {
      if (!isRecord(unlock) || typeof unlock.item !== 'string') continue;
      itemIds.add(unlock.item);
      const unlockTraderId = typeof unlock.trader === 'string' ? unlock.trader : rawTraderId;
      unlocks.push({
        itemId: unlock.item,
        trader: {
          id: unlockTraderId ?? '',
          name: unlockTraderId ? traderName(unlockTraderId) : '—',
          normalizedName: unlockTraderId ?? '',
        },
        level: typeof unlock.level === 'number' ? unlock.level : 1,
      });
    }

    const rawStanding = rawRewards && Array.isArray(rawRewards.traderStanding)
      ? rawRewards.traderStanding
      : [];
    const traderStanding = rawStanding
      .map((entry) => {
        if (!isRecord(entry) || typeof entry.standing !== 'number') return null;
        const standingTraderId = typeof entry.trader === 'string' ? entry.trader : null;
        return {
          trader: { name: standingTraderId ? traderName(standingTraderId) : '—' },
          standing: entry.standing,
        };
      })
      .filter((entry): entry is { trader: { name: string }; standing: number } => entry !== null);

    const requirements: NonNullable<RawTask['taskRequirements']> = [];
    if (Array.isArray(rawTask.taskRequirements)) {
      for (const requirement of rawTask.taskRequirements) {
        if (!isRecord(requirement) || typeof requirement.task !== 'string') continue;
        requirements.push({
          task: { id: requirement.task, name: taskName(requirement.task) },
          status: Array.isArray(requirement.status)
            ? requirement.status.filter((entry): entry is string => typeof entry === 'string')
            : typeof requirement.status === 'string'
              ? requirement.status
              : null,
        });
      }
    }

    normalizedTasks.push({
      id: taskId,
      name: taskName(taskId),
      minPlayerLevel: typeof rawTask.minPlayerLevel === 'number' ? rawTask.minPlayerLevel : 0,
      kappaRequired: rawTask.kappaRequired === true,
      lightkeeperRequired: rawTask.lightkeeperRequired === true,
      trader: rawTraderId
        ? { id: rawTraderId, name: traderName(rawTraderId), normalizedName: rawTraderId }
        : null,
      map: rawMapId
        ? { id: rawMapId, name: mapName(rawMapId), normalizedName: rawMapId }
        : null,
      taskRequirements: requirements,
      objectives,
      finishRewards: {
        offerUnlock: unlocks as NonNullable<RawTask['unlocks']>,
        traderStanding,
      },
      unlocks,
      traderStanding,
    });
  }

  const normalizedBarters: RawBarter[] = [];
  for (const barter of rawBarters) {
    if (!isRecord(barter)) continue;
    const offeredItem = isRecord(barter.offeredItem) ? barter.offeredItem : null;
    const offeredItemId = offeredItem && typeof offeredItem.item === 'string' ? offeredItem.item : null;
    if (!offeredItemId) continue;
    const requiredItems = (Array.isArray(barter.requiredItems) ? barter.requiredItems : [])
      .map((entry) => {
        if (!isRecord(entry) || typeof entry.item !== 'string') return null;
        return {
          itemId: entry.item,
          count: typeof entry.count === 'number' ? entry.count : 1,
        };
      })
      .filter((entry): entry is { itemId: string; count: number } => entry !== null);
    if (requiredItems.length === 0) continue;

    // Only keep barters touching an item used by a task. This keeps the
    // manual-sync payload and the derived item index bounded.
    const touchesTaskItem =
      itemIds.has(offeredItemId) || requiredItems.some((entry) => itemIds.has(entry.itemId));
    if (!touchesTaskItem) continue;

    itemIds.add(offeredItemId);
    for (const entry of requiredItems) itemIds.add(entry.itemId);

    const traderId = typeof barter.trader === 'string' ? barter.trader : '';
    normalizedBarters.push({
      id: typeof barter.id === 'string' ? barter.id : `${offeredItemId}-${normalizedBarters.length}`,
      traderId,
      traderName: traderId ? traderName(traderId) : '—',
      traderNormalized: traderId,
      level: typeof barter.minTraderLevel === 'number' ? barter.minTraderLevel : 1,
      requiredItems,
      offeredItemId,
      offeredCount: typeof offeredItem?.count === 'number' ? offeredItem.count : 1,
    });
  }

  const items: RawItem[] = Array.from(itemIds)
    .sort()
    .map((id) => ({
      id,
      name: itemName(id),
      shortName: itemShortName(id),
      ...iconLinks(id),
      types: [],
      cashOffers: [],
    }));

  return {
    tasks: normalizedTasks,
    items,
    barters: normalizedBarters,
    ammo: [],
    warnings: [
      lang === 'ja'
        ? 'ライブ同期では購入価格・アイテム種別・マップ別詳細は取得していません。静的JSON同期で補完されます。'
        : 'Live sync does not include cash prices, item categories or map details; the static bundle fills those in.',
    ],
  };
}

import type {
  AmmoModel,
  BarterOfferModel,
  CachedDataset,
  DataLoadResult,
  ItemCashOffer,
  ItemModel,
  ItemRef,
  Lang,
  MapRef,
  ObjectiveModel,
  ObjectiveVisitPoint,
  ObjectiveZoneModel,
  TaskDataset,
  TaskNode,
  TaskRequirementLink,
  UnlockModel,
} from '../types/tarkov';
import { buildFallbackAmmo, buildFallbackTasks } from '../data/fallbackData';
import { readCacheRecord, removeCacheRecord, writeCacheRecord } from './cacheStorage';
import { fetchLiveJsonDataset } from './liveJsonSource';

/** json.tarkov.dev is the primary upstream. GraphQL is no longer used. */
export const API_ENDPOINT = 'https://json.tarkov.dev';
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_KEY_PREFIX = 'tarkov_ops_dataset_v4';
const CACHE_VERSION = 4;
const STATIC_DATA_BASE = `${import.meta.env?.BASE_URL ?? '/'}data`;
const REQUEST_TIMEOUT_MS = 20_000;
const ICON_BASE = 'https://assets.tarkov.dev';

export interface LoadOptions {
  /** Bypass the 24h cache and try json.tarkov.dev first (manual SYNC). */
  force?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeCategories(value: unknown): string[] {
  return asArray(value)
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      return isRecord(entry) ? asString(entry.name) : null;
    })
    .filter((name): name is string => name !== null);
}

function fallbackIcon(itemId: string): string {
  return `${ICON_BASE}/${itemId}-icon.webp`;
}

function buildIconLinks(id: string, iconLink: string | null, gridImageLink: string | null) {
  return {
    iconLink: iconLink ?? fallbackIcon(id),
    gridImageLink: gridImageLink ?? `${ICON_BASE}/${id}-grid-image.webp`,
  };
}

function normalizeItemModel(value: unknown): ItemModel | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  if (!id) return null;
  const name = asString(value.name) ?? id;
  const shortName = asString(value.shortName) ?? name;
  const localizedName = asString(value.localizedName) ?? name;
  const localizedShortName = asString(value.localizedShortName) ?? shortName;
  const types = asArray(value.types)
    .map((entry) => (typeof entry === 'string' ? entry : null))
    .filter((entry): entry is string => entry !== null);
  const cashOffers: ItemCashOffer[] = [];
  for (const entry of asArray(value.cashOffers)) {
    if (!isRecord(entry)) continue;
    const traderId = asString(entry.traderId);
    const traderName = asString(entry.traderName);
    if (!traderId || !traderName) continue;
    cashOffers.push({
      traderId,
      traderName,
      traderNormalized: asString(entry.traderNormalized) ?? traderId,
      price: asNumber(entry.price),
      currency: asString(entry.currency) ?? 'RUB',
      minTraderLevel: asNumber(entry.minTraderLevel) ?? 1,
    });
  }
  const icons = buildIconLinks(id, asString(value.iconLink), asString(value.gridImageLink));
  return {
    id,
    name,
    shortName,
    localizedName,
    localizedShortName,
    ...icons,
    categories: types.length > 0 ? types : normalizeCategories(value.categories),
    types,
    cashOffers,
  };
}

function normalizeItemRef(value: unknown): ItemRef | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  if (!id) return null;
  const name = asString(value.name) ?? id;
  const shortName = asString(value.shortName) ?? name;
  const categories = normalizeCategories(value.categories);
  const icons = buildIconLinks(id, asString(value.iconLink), asString(value.gridImageLink));
  return {
    id,
    name,
    shortName,
    localizedName: asString(value.localizedName) ?? name,
    localizedShortName: asString(value.localizedShortName) ?? shortName,
    ...icons,
    categories,
  };
}

function itemRefFromModel(item: ItemModel): ItemRef {
  return {
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    localizedName: item.localizedName,
    localizedShortName: item.localizedShortName,
    iconLink: item.iconLink,
    gridImageLink: item.gridImageLink,
    categories: item.categories,
  };
}

function placeholderItemRef(id: string): ItemRef {
  return {
    id,
    name: id,
    shortName: id,
    localizedName: id,
    localizedShortName: id,
    iconLink: fallbackIcon(id),
    gridImageLink: `${ICON_BASE}/${id}-grid-image.webp`,
    categories: [],
  };
}

function normalizeBarter(value: unknown): BarterOfferModel | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const offeredItemId = asString(value.offeredItemId);
  if (!id || !offeredItemId) return null;
  const requiredItems = asArray(value.requiredItems)
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const itemId = asString(entry.itemId);
      if (!itemId) return null;
      return { itemId, count: asNumber(entry.count) ?? 1 };
    })
    .filter((entry): entry is { itemId: string; count: number } => entry !== null);
  if (requiredItems.length === 0) return null;
  const traderId = asString(value.traderId) ?? '';
  return {
    id,
    traderId,
    traderName: asString(value.traderName) ?? '—',
    traderNormalized: asString(value.traderNormalized) ?? traderId,
    level: asNumber(value.level) ?? 1,
    requiredItems,
    offeredItemId,
    offeredCount: asNumber(value.offeredCount) ?? 1,
  };
}

function normalizeStatus(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const statuses = value.filter((entry): entry is string => typeof entry === 'string');
    return statuses.length > 0 ? statuses.join(', ') : null;
  }
  return null;
}

function normalizeRequirements(value: unknown): TaskRequirementLink[] {
  const result: TaskRequirementLink[] = [];
  for (const entry of asArray(value)) {
    if (!isRecord(entry) || !isRecord(entry.task)) continue;
    const taskId = asString(entry.task.id);
    if (!taskId) continue;
    result.push({
      taskId,
      taskName: asString(entry.task.name) ?? taskId,
      status: normalizeStatus(entry.status),
    });
  }
  return result;
}

function resolveObjectiveItems(
  entry: Record<string, unknown>,
  itemById: Map<string, ItemRef>,
): ItemRef[] {
  const resolved: ItemRef[] = [];
  const seen = new Set<string>();

  const push = (item: ItemRef | null) => {
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    resolved.push(item);
  };

  for (const raw of asArray(entry.items)) {
    if (typeof raw === 'string') {
      push(itemById.get(raw) ?? placeholderItemRef(raw));
    } else {
      push(normalizeItemRef(raw));
    }
  }
  for (const raw of asArray(entry.itemIds)) {
    if (typeof raw !== 'string') continue;
    push(itemById.get(raw) ?? placeholderItemRef(raw));
  }
  for (const raw of asArray(entry.usingWeapon)) {
    if (typeof raw !== 'string') continue;
    push(itemById.get(raw) ?? placeholderItemRef(raw));
  }
  const legacyItem = normalizeItemRef(entry.item);
  if (legacyItem && resolved.length === 0) push(legacyItem);

  return resolved;
}

function normalizeMap(value: unknown): MapRef | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const name = asString(value.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    normalizedName: asString(value.normalizedName) ?? name,
  };
}

function resolveMap(value: unknown): MapRef | null {
  if (typeof value === 'string') return null;
  return normalizeMap(value);
}

function normalizeObjectives(
  value: unknown,
  itemById: Map<string, ItemRef>,
): ObjectiveModel[] {
  const result: ObjectiveModel[] = [];
  for (const entry of asArray(value)) {
    if (!isRecord(entry)) continue;
    const id = asString(entry.id);
    if (!id) continue;

    const items = resolveObjectiveItems(entry, itemById);

    const maps: MapRef[] = [];
    const seenMapIds = new Set<string>();
    const pushMap = (map: MapRef | null) => {
      if (!map || seenMapIds.has(map.id)) return;
      seenMapIds.add(map.id);
      maps.push(map);
    };
    for (const raw of asArray(entry.maps)) {
      pushMap(resolveMap(raw));
    }

    const requiredKeys: ItemRef[] = [];
    const seenKeyIds = new Set<string>();
    const pushKey = (key: ItemRef | null) => {
      if (!key || seenKeyIds.has(key.id)) return;
      seenKeyIds.add(key.id);
      requiredKeys.push(key);
    };
    for (const raw of asArray(entry.requiredKeyIds)) {
      if (typeof raw !== 'string') continue;
      pushKey(itemById.get(raw) ?? placeholderItemRef(raw));
    }
    for (const raw of asArray(entry.requiredKeys)) {
      if (typeof raw === 'string') {
        pushKey(itemById.get(raw) ?? placeholderItemRef(raw));
      } else if (isRecord(raw)) {
        const keyId = asString(raw.id);
        if (keyId) pushKey(itemById.get(keyId) ?? placeholderItemRef(keyId));
        else pushKey(normalizeItemRef(raw));
      }
    }

    const zones: ObjectiveZoneModel[] = [];
    for (const raw of asArray(entry.zones)) {
      if (!isRecord(raw)) continue;
      const zoneId = asString(raw.id) ?? '';
      pushMap(resolveMap(raw.map));
      zones.push({ id: zoneId, map: resolveMap(raw.map) });
    }

    const possibleLocations: ObjectiveVisitPoint[] = [];
    for (const raw of asArray(entry.possibleLocations)) {
      if (!isRecord(raw)) continue;
      pushMap(resolveMap(raw.map));
      const positions = Array.isArray(raw.positions) ? raw.positions : [];
      possibleLocations.push({ map: resolveMap(raw.map), positionCount: positions.length });
    }

    result.push({
      id,
      type: asString(entry.type) ?? 'unknown',
      description: asString(entry.description) ?? '',
      optional: asBoolean(entry.optional),
      item: items[0] ?? null,
      items,
      requiredKeys,
      maps,
      zones,
      possibleLocations,
      count: asNumber(entry.count),
      foundInRaid: asBoolean(entry.foundInRaid),
    });
  }
  return result;
}

function normalizeUnlocks(
  value: unknown,
  itemById: Map<string, ItemRef>,
): UnlockModel[] {
  const result: UnlockModel[] = [];
  for (const entry of asArray(value)) {
    if (!isRecord(entry)) continue;
    const embedded = normalizeItemRef(entry.item);
    const itemId = asString(entry.itemId) ?? embedded?.id ?? null;
    if (!itemId) continue;
    const item = embedded ?? itemById.get(itemId) ?? placeholderItemRef(itemId);

    const trader = isRecord(entry.trader) ? entry.trader : null;
    result.push({
      itemId: item.id,
      itemName: item.name,
      shortName: item.shortName,
      localizedName: item.localizedName,
      localizedShortName: item.localizedShortName,
      iconLink: item.iconLink,
      gridImageLink: item.gridImageLink,
      categories: item.categories,
      traderName: asString(trader?.name) ?? '—',
      traderNormalized: asString(trader?.normalizedName) ?? asString(trader?.id) ?? '',
      level: asNumber(entry.level) ?? 1,
    });
  }
  return result;
}

function normalizeTask(value: unknown, itemById: Map<string, ItemRef>): TaskNode | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const name = asString(value.name);
  if (!id || !name) return null;

  const traderRaw = isRecord(value.trader) ? value.trader : null;
  const traderId = traderRaw ? asString(traderRaw.id) : null;
  const traderName = traderRaw ? asString(traderRaw.name) : null;

  const mapRaw = isRecord(value.map) ? value.map : null;
  const mapId = mapRaw ? asString(mapRaw.id) : null;
  const mapName = mapRaw ? asString(mapRaw.name) : null;

  const rewards = isRecord(value.finishRewards) ? value.finishRewards : null;
  const standingRaw = value.traderStanding ?? rewards?.traderStanding;
  const standing = asArray(standingRaw)
    .map((entry) => {
      if (!isRecord(entry) || !isRecord(entry.trader)) return null;
      const traderNameRaw = asString(entry.trader.name);
      const valueRaw = asNumber(entry.standing);
      if (!traderNameRaw || valueRaw === null) return null;
      return { traderName: traderNameRaw, standing: valueRaw };
    })
    .filter((entry): entry is { traderName: string; standing: number } => entry !== null);

  const unlocksRaw = value.unlocks ?? rewards?.offerUnlock;

  return {
    id,
    name,
    minPlayerLevel: asNumber(value.minPlayerLevel) ?? 0,
    kappaRequired: asBoolean(value.kappaRequired),
    lightkeeperRequired: asBoolean(value.lightkeeperRequired),
    trader:
      traderId && traderName
        ? {
            id: traderId,
            name: traderName,
            normalizedName: asString(traderRaw?.normalizedName) ?? traderName,
          }
        : null,
    map:
      mapId && mapName
        ? {
            id: mapId,
            name: mapName,
            normalizedName: asString(mapRaw?.normalizedName) ?? mapName,
          }
        : null,
    requirements: normalizeRequirements(value.taskRequirements),
    objectives: normalizeObjectives(value.objectives, itemById),
    unlocks: normalizeUnlocks(unlocksRaw, itemById),
    traderStanding: standing,
  };
}

function normalizeAmmo(value: unknown, itemById: Map<string, ItemRef>): AmmoModel | null {
  if (!isRecord(value)) return null;
  const embedded = normalizeItemRef(value.item);
  const id = embedded?.id ?? null;
  const item = embedded ?? (id ? itemById.get(id) ?? null : null);
  if (!item) return null;
  return {
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    iconLink: item.iconLink,
    gridImageLink: item.gridImageLink,
    categories: item.categories,
    caliber: asString(value.caliber) ?? '—',
    penetrationPower: asNumber(value.penetrationPower),
    damage: asNumber(value.damage),
  };
}

/**
 * Converts raw payloads (bundled static JSON, live json.tarkov.dev data or the
 * hand-curated fallback) into normalized models. Invalid individual nodes are
 * skipped and reported as warnings instead of failing the whole dataset.
 */
export function normalizeDataset(
  rawTasks: unknown,
  rawAmmo: unknown,
  lang: Lang,
  source: TaskDataset['source'],
  fetchedAt: number,
  warnings: string[] = [],
  extras: { items?: unknown; barters?: unknown } = {},
): TaskDataset {
  const items: ItemModel[] = [];
  const seenItemIds = new Set<string>();
  for (const raw of asArray(extras.items)) {
    const item = normalizeItemModel(raw);
    if (!item || seenItemIds.has(item.id)) continue;
    seenItemIds.add(item.id);
    items.push(item);
  }
  const itemById = new Map<string, ItemRef>(
    items.map((item) => [item.id, itemRefFromModel(item)]),
  );

  const tasks: TaskNode[] = [];
  const seenTaskIds = new Set<string>();
  for (const rawTask of asArray(rawTasks)) {
    const task = normalizeTask(rawTask, itemById);
    if (!task) {
      warnings.push('One task entry was skipped because required fields were missing.');
      continue;
    }
    if (seenTaskIds.has(task.id)) continue;
    seenTaskIds.add(task.id);
    tasks.push(task);
  }
  tasks.sort((a, b) => a.name.localeCompare(b.name, lang === 'ja' ? 'ja' : 'en'));

  const barters: BarterOfferModel[] = [];
  const seenBarterIds = new Set<string>();
  for (const raw of asArray(extras.barters)) {
    const barter = normalizeBarter(raw);
    if (!barter || seenBarterIds.has(barter.id)) continue;
    seenBarterIds.add(barter.id);
    barters.push(barter);
  }

  const ammo: AmmoModel[] = [];
  const seenAmmoIds = new Set<string>();
  for (const rawItem of asArray(rawAmmo)) {
    const entry = normalizeAmmo(rawItem, itemById);
    if (!entry) continue;
    if (seenAmmoIds.has(entry.id)) continue;
    seenAmmoIds.add(entry.id);
    ammo.push(entry);
  }
  ammo.sort((a, b) => a.name.localeCompare(b.name, lang === 'ja' ? 'ja' : 'en'));

  return { tasks, ammo, items, barters, source, fetchedAt, lang, warnings };
}

function buildFallbackDataset(lang: Lang, error: string): TaskDataset {
  const dataset = normalizeDataset(
    buildFallbackTasks(lang),
    buildFallbackAmmo(lang),
    lang,
    'fallback',
    Date.now(),
  );
  return {
    ...dataset,
    warnings: [error],
  };
}

function cacheKey(lang: Lang): string {
  return `${CACHE_KEY_PREFIX}:${lang}`;
}

function isCachedDataset(value: unknown): value is CachedDataset {
  return (
    isRecord(value) &&
    value.version === CACHE_VERSION &&
    typeof value.fetchedAt === 'number' &&
    Array.isArray(value.tasks) &&
    Array.isArray(value.ammo) &&
    Array.isArray(value.items) &&
    Array.isArray(value.barters) &&
    (value.lang === 'ja' || value.lang === 'en')
  );
}

async function readCachedDataset(lang: Lang): Promise<CachedDataset | null> {
  const raw = await readCacheRecord<unknown>(cacheKey(lang));
  if (!isCachedDataset(raw) || raw.lang !== lang) return null;
  return raw;
}

async function writeCachedDataset(dataset: TaskDataset): Promise<void> {
  const record: CachedDataset = {
    version: CACHE_VERSION,
    lang: dataset.lang,
    fetchedAt: dataset.fetchedAt,
    tasks: dataset.tasks,
    ammo: dataset.ammo,
    items: dataset.items,
    barters: dataset.barters,
  };
  await writeCacheRecord(cacheKey(dataset.lang), record);
}

export function isCacheFresh(fetchedAt: number, now = Date.now()): boolean {
  return now - fetchedAt < CACHE_TTL_MS && fetchedAt <= now + 60_000;
}

function describeError(error: unknown, lang: Lang): string {
  const ja = lang === 'ja';
  if (error instanceof DOMException && error.name === 'AbortError') {
    return ja
      ? 'json.tarkov.dev への接続がタイムアウトしました。'
      : 'The request to json.tarkov.dev timed out.';
  }
  if (error instanceof TypeError) {
    return ja
      ? 'ネットワークに接続できませんでした。オフラインの可能性があります。'
      : 'Network unreachable. You may be offline.';
  }
  const message = error instanceof Error ? error.message : String(error);
  return ja ? `データ取得に失敗しました: ${message}` : `Failed to load data: ${message}`;
}

interface StaticDataset {
  dataset: TaskDataset;
  generatedAt: number;
}

function staticDataUrl(lang: Lang, kind: 'tasks' | 'items' | 'barters' | 'ammo', bust: boolean): string {
  const suffix = bust ? `?v=${Date.now()}` : '';
  return `${STATIC_DATA_BASE}/${kind}-${lang}.json${suffix}`;
}

async function fetchStaticPayload(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function readStaticEntries(
  payload: unknown,
  key: 'tasks' | 'items' | 'barters' | 'ammo',
): { entries: unknown[]; generatedAt: number } | null {
  if (Array.isArray(payload)) {
    return { entries: payload, generatedAt: 0 };
  }
  if (!isRecord(payload) || !Array.isArray(payload[key])) return null;
  const generatedAt =
    typeof payload.generatedAt === 'number' && Number.isFinite(payload.generatedAt)
      ? payload.generatedAt
      : 0;
  return { entries: payload[key] as unknown[], generatedAt };
}

/**
 * Reads the pre-generated `public/data/*.json` bundle. These files are the
 * normal boot path, so a missing or malformed file simply returns `null` and
 * lets the caller fall through to cache / live data / bundled fallback.
 */
async function loadStaticDataset(lang: Lang, bust = false): Promise<StaticDataset | null> {
  // Item and ammo names are kept in English for both languages so that the
  // in-game item names are displayed unchanged regardless of UI language.
  const [tasksPayload, itemsPayload, bartersPayload, ammoPayload] = await Promise.all([
    fetchStaticPayload(staticDataUrl(lang, 'tasks', bust)),
    fetchStaticPayload(staticDataUrl('en', 'items', bust)),
    fetchStaticPayload(staticDataUrl(lang, 'barters', bust)),
    fetchStaticPayload(staticDataUrl('en', 'ammo', bust)),
  ]);

  const tasksFile = readStaticEntries(tasksPayload, 'tasks');
  if (!tasksFile || tasksFile.entries.length === 0) return null;

  const itemsFile = readStaticEntries(itemsPayload, 'items');
  const bartersFile = readStaticEntries(bartersPayload, 'barters');
  const ammoFile = readStaticEntries(ammoPayload, 'ammo');
  const generatedAt = Math.max(
    tasksFile.generatedAt,
    itemsFile?.generatedAt ?? 0,
    bartersFile?.generatedAt ?? 0,
    ammoFile?.generatedAt ?? 0,
  );

  const dataset = normalizeDataset(
    tasksFile.entries,
    ammoFile?.entries ?? [],
    lang,
    'static',
    generatedAt > 0 ? generatedAt : Date.now(),
    [],
    { items: itemsFile?.entries ?? [], barters: bartersFile?.entries ?? [] },
  );
  if (dataset.tasks.length === 0) return null;
  return { dataset, generatedAt: dataset.fetchedAt };
}

async function requestLiveDataset(lang: Lang): Promise<TaskDataset> {
  const live = await fetchLiveJsonDataset(lang);
  if (live.tasks.length === 0) {
    throw new Error('json.tarkov.dev returned zero tasks.');
  }
  return normalizeDataset(
    live.tasks,
    live.ammo,
    lang,
    'network',
    Date.now(),
    live.warnings,
    { items: live.items, barters: live.barters },
  );
}

function cachedAsDataset(cached: CachedDataset, lang: Lang): TaskDataset {
  return {
    tasks: cached.tasks,
    ammo: cached.ammo,
    items: cached.items,
    barters: cached.barters,
    source: 'cache',
    fetchedAt: cached.fetchedAt,
    lang,
    warnings: [],
  };
}

/**
 * Loads the phase 1 dataset for a language.
 *
 * Normal boot order:
 * 1. Fresh local cache (< 24h) when no sync was requested.
 * 2. Pre-generated static JSON in `public/data/` (primary boot source).
 * 3. Stale cache when it is newer than the static bundle.
 * 4. Live json.tarkov.dev (only if nothing else is available).
 *
 * Manual sync tries json.tarkov.dev first, then a cache-busted static bundle,
 * then stale cache, then the bundled fallback.
 */
export async function loadTarkovData(lang: Lang, options: LoadOptions = {}): Promise<DataLoadResult> {
  const cached = await readCachedDataset(lang);
  const cacheIsFresh = cached !== null && isCacheFresh(cached.fetchedAt);

  if (!options.force && cached && cacheIsFresh) {
    return { dataset: cachedAsDataset(cached, lang), cacheState: 'fresh', error: null };
  }

  if (options.force) {
    try {
      const dataset = await requestLiveDataset(lang);
      await writeCachedDataset(dataset);
      return { dataset, cacheState: 'bypassed', error: null };
    } catch (error) {
      const message = describeError(error, lang);
      const staticDataset = await loadStaticDataset(lang, true);
      if (staticDataset) {
        return { dataset: staticDataset.dataset, cacheState: 'static', error: message };
      }
      if (cached) {
        return {
          dataset: { ...cachedAsDataset(cached, lang), warnings: [message] },
          cacheState: 'stale',
          error: message,
        };
      }
      return { dataset: buildFallbackDataset(lang, message), cacheState: 'missing', error: message };
    }
  }

  const staticDataset = await loadStaticDataset(lang);
  if (staticDataset) {
    if (!cached || staticDataset.dataset.fetchedAt >= cached.fetchedAt) {
      return { dataset: staticDataset.dataset, cacheState: 'static', error: null };
    }
  }

  if (cached) {
    return { dataset: cachedAsDataset(cached, lang), cacheState: 'stale', error: null };
  }

  const liveError = null;
  try {
    const dataset = await requestLiveDataset(lang);
    await writeCachedDataset(dataset);
    return { dataset, cacheState: 'missing', error: liveError };
  } catch (error) {
    const message = describeError(error, lang);
    const retryStatic = await loadStaticDataset(lang);
    if (retryStatic) {
      return {
        dataset: { ...retryStatic.dataset, warnings: [message] },
        cacheState: 'static',
        error: message,
      };
    }
    return { dataset: buildFallbackDataset(lang, message), cacheState: 'missing', error: message };
  }
}

export async function syncTarkovData(lang: Lang): Promise<DataLoadResult> {
  return loadTarkovData(lang, { force: true });
}

export async function clearTarkovCache(lang?: Lang): Promise<void> {
  if (lang) {
    await removeCacheRecord(cacheKey(lang));
    return;
  }
  await Promise.all([removeCacheRecord(cacheKey('ja')), removeCacheRecord(cacheKey('en'))]);
}

export interface CacheSummary {
  exists: boolean;
  fetchedAt: number | null;
  expired: boolean;
  taskCount: number;
}

export async function getCacheSummary(lang: Lang): Promise<CacheSummary> {
  const cached = await readCachedDataset(lang);
  if (!cached) {
    return { exists: false, fetchedAt: null, expired: true, taskCount: 0 };
  }
  return {
    exists: true,
    fetchedAt: cached.fetchedAt,
    expired: !isCacheFresh(cached.fetchedAt),
    taskCount: cached.tasks.length,
  };
}

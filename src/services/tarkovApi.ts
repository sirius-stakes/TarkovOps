import type {
  AmmoModel,
  CachedDataset,
  DataLoadResult,
  ItemRef,
  Lang,
  ObjectiveModel,
  RawAmmo,
  RawTask,
  TaskDataset,
  TaskNode,
  TaskRequirementLink,
  UnlockModel,
} from '../types/tarkov';
import { buildFallbackAmmo, buildFallbackTasks } from '../data/fallbackData';
import { readCacheRecord, removeCacheRecord, writeCacheRecord } from './cacheStorage';

export const API_ENDPOINT = 'https://api.tarkov.dev/graphql';
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_KEY_PREFIX = 'tarkov_ops_dataset_v2';
const CACHE_VERSION = 2;
const STATIC_DATA_BASE = `${import.meta.env?.BASE_URL ?? '/'}data`;
const REQUEST_TIMEOUT_MS = 20_000;

const PHASE1_QUERY = /* GraphQL */ `
  query TarkovOpsPhase1($lang: LanguageCode!) {
    tasks(lang: $lang) {
      id
      name
      minPlayerLevel
      kappaRequired
      lightkeeperRequired
      trader {
        id
        name
        normalizedName
      }
      map {
        id
        name
        normalizedName
      }
      taskRequirements {
        task {
          id
          name
        }
        status
      }
      objectives {
        id
        type
        description
        optional
        ... on TaskObjectiveItem {
          item {
            id
            name
            shortName
            iconLink
            gridImageLink
            categories {
              name
            }
          }
          items {
            id
            name
            shortName
            iconLink
            gridImageLink
            categories {
              name
            }
          }
          count
          foundInRaid
        }
      }
      finishRewards {
        offerUnlock {
          item {
            id
            name
            shortName
            iconLink
            gridImageLink
            categories {
              name
            }
          }
          trader {
            name
            normalizedName
          }
          level
        }
        traderStanding {
          trader {
            name
          }
          standing
        }
      }
    }
    ammo(lang: $lang) {
      item {
        id
        name
        shortName
        iconLink
        gridImageLink
        categories {
          name
        }
      }
      caliber
      penetrationPower
      damage
    }
  }
`;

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
    .map((entry) => (isRecord(entry) ? asString(entry.name) : null))
    .filter((name): name is string => name !== null);
}

function normalizeItemRef(value: unknown): ItemRef | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const name = asString(value.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    shortName: asString(value.shortName) ?? name,
    iconLink: asString(value.iconLink),
    gridImageLink: asString(value.gridImageLink),
    categories: normalizeCategories(value.categories),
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
    const taskName = asString(entry.task.name);
    if (!taskId) continue;
    result.push({
      taskId,
      taskName: taskName ?? taskId,
      status: normalizeStatus(entry.status),
    });
  }
  return result;
}

function normalizeObjectives(value: unknown): ObjectiveModel[] {
  const result: ObjectiveModel[] = [];
  for (const entry of asArray(value)) {
    if (!isRecord(entry)) continue;
    const id = asString(entry.id);
    if (!id) continue;

    const legacyItem = normalizeItemRef(entry.item);
    const modernItem = normalizeItemRef(asArray(entry.items).find(isRecord));

    result.push({
      id,
      type: asString(entry.type) ?? 'unknown',
      description: asString(entry.description) ?? '',
      optional: asBoolean(entry.optional),
      item: legacyItem ?? modernItem,
      count: asNumber(entry.count),
      foundInRaid: asBoolean(entry.foundInRaid),
    });
  }
  return result;
}

function normalizeUnlocks(value: unknown): UnlockModel[] {
  const result: UnlockModel[] = [];
  for (const entry of asArray(value)) {
    if (!isRecord(entry)) continue;
    const item = normalizeItemRef(entry.item);
    if (!item) continue;

    const trader = isRecord(entry.trader) ? entry.trader : null;
    result.push({
      itemId: item.id,
      itemName: item.name,
      shortName: item.shortName,
      iconLink: item.iconLink,
      gridImageLink: item.gridImageLink,
      categories: item.categories,
      traderName: asString(trader?.name) ?? '—',
      traderNormalized: asString(trader?.normalizedName) ?? '',
      level: asNumber(entry.level) ?? 1,
    });
  }
  return result;
}

function normalizeTask(value: unknown): TaskNode | null {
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
  const standing = rewards
    ? asArray(rewards.traderStanding)
        .map((entry) => {
          if (!isRecord(entry) || !isRecord(entry.trader)) return null;
          const traderNameRaw = asString(entry.trader.name);
          const valueRaw = asNumber(entry.standing);
          if (!traderNameRaw || valueRaw === null) return null;
          return { traderName: traderNameRaw, standing: valueRaw };
        })
        .filter((entry): entry is { traderName: string; standing: number } => entry !== null)
    : [];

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
    objectives: normalizeObjectives(value.objectives),
    unlocks: rewards ? normalizeUnlocks(rewards.offerUnlock) : [],
    traderStanding: standing,
  };
}

function normalizeAmmo(value: unknown): AmmoModel | null {
  if (!isRecord(value)) return null;
  const item = normalizeItemRef(value.item);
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
 * Converts raw GraphQL payloads (or the bundled fallback) into normalized
 * models. Invalid individual nodes are skipped and reported as warnings
 * instead of failing the whole dataset.
 */
export function normalizeDataset(
  rawTasks: unknown,
  rawAmmo: unknown,
  lang: Lang,
  source: TaskDataset['source'],
  fetchedAt: number,
  warnings: string[] = [],
): TaskDataset {
  const tasks: TaskNode[] = [];
  const seenTaskIds = new Set<string>();
  for (const rawTask of asArray(rawTasks)) {
    const task = normalizeTask(rawTask);
    if (!task) {
      warnings.push('One task entry was skipped because required fields were missing.');
      continue;
    }
    if (seenTaskIds.has(task.id)) continue;
    seenTaskIds.add(task.id);
    tasks.push(task);
  }
  tasks.sort((a, b) => a.name.localeCompare(b.name, lang === 'ja' ? 'ja' : 'en'));

  const ammo: AmmoModel[] = [];
  const seenAmmoIds = new Set<string>();
  for (const rawItem of asArray(rawAmmo)) {
    const entry = normalizeAmmo(rawItem);
    if (!entry) continue;
    if (seenAmmoIds.has(entry.id)) continue;
    seenAmmoIds.add(entry.id);
    ammo.push(entry);
  }
  ammo.sort((a, b) => a.name.localeCompare(b.name, lang === 'ja' ? 'ja' : 'en'));

  return { tasks, ammo, source, fetchedAt, lang, warnings };
}

function buildFallbackDataset(lang: Lang, error: string): TaskDataset {
  const dataset = normalizeDataset(
    buildFallbackTasks(lang) satisfies RawTask[],
    buildFallbackAmmo(lang) satisfies RawAmmo[],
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
  };
  await writeCacheRecord(cacheKey(dataset.lang), record);
}

export function isCacheFresh(fetchedAt: number, now = Date.now()): boolean {
  return now - fetchedAt < CACHE_TTL_MS && fetchedAt <= now + 60_000;
}

class ApiError extends Error {
  status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function describeError(error: unknown, lang: Lang): string {
  const ja = lang === 'ja';
  const status = error instanceof ApiError ? error.status : null;
  if (status === 429) {
    return ja
      ? 'tarkov.dev がレート制限中です。キャッシュがある場合はそのまま利用しています。'
      : 'tarkov.dev is rate limiting requests. Cached data is used when available.';
  }
  if (status !== null) {
    return ja
      ? `tarkov.dev へ接続できませんでした（HTTP ${status}）。`
      : `Could not reach tarkov.dev (HTTP ${status}).`;
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return ja
      ? 'tarkov.dev への接続がタイムアウトしました。'
      : 'The request to tarkov.dev timed out.';
  }
  if (error instanceof TypeError) {
    return ja
      ? 'ネットワークに接続できませんでした。オフラインの可能性があります。'
      : 'Network unreachable. You may be offline.';
  }
  const message = error instanceof Error ? error.message : String(error);
  return ja ? `データ取得に失敗しました: ${message}` : `Failed to load data: ${message}`;
}

type RemotePayload = { tasks: unknown; ammo: unknown; warnings: string[] };

const inflightRequests = new Map<Lang, Promise<RemotePayload>>();

async function requestTarkovDataInternal(lang: Lang): Promise<RemotePayload> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: PHASE1_QUERY,
        variables: { lang },
        operationName: 'TarkovOpsPhase1',
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new ApiError(`tarkov.dev responded with HTTP ${response.status}`, response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError('tarkov.dev returned an invalid JSON response', response.status);
  }

  if (!isRecord(payload)) {
    throw new ApiError('tarkov.dev returned an unexpected payload', response.status);
  }

  const warnings: string[] = [];
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    for (const entry of payload.errors) {
      if (isRecord(entry)) {
        const message = asString(entry.message);
        if (message) warnings.push(message);
      }
    }
  }

  const data = isRecord(payload.data) ? payload.data : null;
  if (!data) {
    const message = warnings[0] ?? `tarkov.dev responded with HTTP ${response.status}`;
    throw new ApiError(message, response.status);
  }

  if (!Array.isArray(data.tasks)) {
    throw new ApiError('Task data was missing from the tarkov.dev response', response.status);
  }

  return {
    tasks: data.tasks,
    ammo: Array.isArray(data.ammo) ? data.ammo : [],
    warnings,
  };
}

/**
 * Deduplicates concurrent requests for the same language. React StrictMode
 * mounts effects twice in development, and a manual sync can race with the
 * initial load; neither should produce duplicate API traffic.
 */
function requestTarkovData(lang: Lang): Promise<RemotePayload> {
  const existing = inflightRequests.get(lang);
  if (existing) return existing;

  const request = requestTarkovDataInternal(lang).finally(() => {
    inflightRequests.delete(lang);
  });
  inflightRequests.set(lang, request);
  return request;
}

export interface LoadOptions {
  /** Manual sync: ignore a fresh cache and always hit the network. */
  force?: boolean;
}

interface StaticDataset {
  dataset: TaskDataset;
  generatedAt: number;
}

function staticDataUrl(lang: Lang, kind: 'tasks' | 'ammo'): string {
  return `${STATIC_DATA_BASE}/${kind}-${lang}.json`;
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
  key: 'tasks' | 'ammo',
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
async function loadStaticDataset(lang: Lang): Promise<StaticDataset | null> {
  const [tasksPayload, ammoPayload] = await Promise.all([
    fetchStaticPayload(staticDataUrl(lang, 'tasks')),
    fetchStaticPayload(staticDataUrl(lang, 'ammo')),
  ]);

  const tasksFile = readStaticEntries(tasksPayload, 'tasks');
  if (!tasksFile || tasksFile.entries.length === 0) return null;

  const ammoFile = readStaticEntries(ammoPayload, 'ammo');
  const generatedAt = Math.max(tasksFile.generatedAt, ammoFile?.generatedAt ?? 0);

  const dataset = normalizeDataset(
    tasksFile.entries,
    ammoFile?.entries ?? [],
    lang,
    'static',
    generatedAt > 0 ? generatedAt : Date.now(),
  );
  if (dataset.tasks.length === 0) return null;
  return { dataset, generatedAt: dataset.fetchedAt };
}

/**
 * Loads the phase 1 dataset for a language.
 *
 * Normal boot order:
 * 1. Fresh local cache (< 24h) when no sync was requested.
 * 2. Pre-generated static JSON in `public/data/` (first-run / cache-less).
 * 3. Live tarkov.dev fetch (stale cache or missing static bundle).
 *
 * Failure always degrades safely: stale cache -> static JSON -> bundled data.
 * Manual sync forces the network step and still falls back the same way.
 */
export async function loadTarkovData(lang: Lang, options: LoadOptions = {}): Promise<DataLoadResult> {
  const cached = await readCachedDataset(lang);
  const cacheIsFresh = cached !== null && isCacheFresh(cached.fetchedAt);

  if (!options.force && cached && cacheIsFresh) {
    return {
      dataset: {
        tasks: cached.tasks,
        ammo: cached.ammo,
        source: 'cache',
        fetchedAt: cached.fetchedAt,
        lang,
        warnings: [],
      },
      cacheState: 'fresh',
      error: null,
    };
  }

  // First run: prefer the bundled static JSON so no API call is required.
  if (!options.force && !cached) {
    const staticDataset = await loadStaticDataset(lang);
    if (staticDataset) {
      return { dataset: staticDataset.dataset, cacheState: 'static', error: null };
    }
  }

  try {
    const remote = await requestTarkovData(lang);
    const dataset = normalizeDataset(
      remote.tasks,
      remote.ammo,
      lang,
      'network',
      Date.now(),
      remote.warnings,
    );
    await writeCachedDataset(dataset);
    return {
      dataset,
      cacheState: options.force ? 'bypassed' : cached ? 'stale' : 'missing',
      error: null,
    };
  } catch (error) {
    const message = describeError(error, lang);
    if (cached) {
      return {
        dataset: {
          tasks: cached.tasks,
          ammo: cached.ammo,
          source: 'cache',
          fetchedAt: cached.fetchedAt,
          lang,
          warnings: [message],
        },
        cacheState: 'stale',
        error: message,
      };
    }

    const staticDataset = await loadStaticDataset(lang);
    if (staticDataset) {
      return {
        dataset: { ...staticDataset.dataset, warnings: [message] },
        cacheState: 'static',
        error: message,
      };
    }

    return {
      dataset: buildFallbackDataset(lang, message),
      cacheState: 'missing',
      error: message,
    };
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

#!/usr/bin/env node
/**
 * Pre-generates the static TarkovOps data bundle from json.tarkov.dev.
 *
 * Usage:
 *   npm run fetch-data
 *   npm run fetch-data -- --lang ja
 *
 * Primary endpoints (see https://json.tarkov.dev/endpoints):
 *   /regular/tasks        + /regular/tasks_{ja,en}      task names / objective text
 *   /regular/items        + /regular/items_{ja,en}      item names / icons / cash offers
 *   /regular/traders      + /regular/traders_{ja,en}    trader names
 *   /regular/maps         + /regular/maps_{ja,en}       map names
 *   /regular/barters                                    barter offers (item IDs)
 *
 * Outputs (only replaced after a successful, non-empty fetch):
 *   public/data/tasks-ja.json / tasks-en.json
 *   public/data/items-ja.json / items-en.json
 *   public/data/barters-ja.json / barters-en.json
 *   public/data/ammo-ja.json / ammo-en.json
 *
 * If json.tarkov.dev is unavailable, existing files are left untouched and
 * the command exits with a non-zero status and a readable error message.
 */

import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://json.tarkov.dev';
const GAME_MODE = 'regular';
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_ATTEMPTS = 3;
const LANGS = ['ja', 'en'];
const ICON_BASE = 'https://assets.tarkov.dev';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUTPUT_DIR = join(ROOT, 'public', 'data');

function parseArgs(argv) {
  const result = { langs: LANGS };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--lang') {
      const value = argv[index + 1];
      if (value !== 'ja' && value !== 'en') {
        throw new Error('--lang には ja または en を指定してください。');
      }
      result.langs = [value];
      index += 1;
    }
  }
  return result;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(path) {
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE}/${GAME_MODE}/${path}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TarkovOps/0.1 static-data-generator',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const payload = await response.json();
      if (!payload || typeof payload !== 'object' || payload.error) {
        throw new Error(`json.tarkov.dev returned an error payload for /${path}`);
      }
      return payload;
    } catch (error) {
      lastError = error;
      const label = error?.name === 'AbortError' ? 'タイムアウト' : error?.message ?? String(error);
      if (attempt < MAX_ATTEMPTS) {
        const wait = attempt * 2_000;
        console.warn(
          `[fetch-data] ${path} 取得失敗 (${attempt}/${MAX_ATTEMPTS}): ${label} — ${wait / 1000}秒後に再試行します。`,
        );
        await sleep(wait);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error(`/${path} の取得に失敗しました。`);
}

function normalizeStatus(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const statuses = value.filter((entry) => typeof entry === 'string');
    return statuses.length > 0 ? statuses.join(', ') : null;
  }
  return null;
}

function humanize(value) {
  if (typeof value !== 'string' || value.length === 0) return '';
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function translationValue(map, key) {
  if (!key) return null;
  const value = map?.[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  // Some upstream keys return the raw id (or `<id>`) as a placeholder.
  if (trimmed === key || /^[0-9a-f]{24}$/i.test(trimmed)) return null;
  return value;
}

function resolveName(translation, rawName, fallback, id) {
  return translationValue(translation, rawName) ?? fallback ?? id;
}

function buildTraders(rawTraders, translations) {
  const byId = new Map();
  for (const [id, trader] of Object.entries(rawTraders ?? {})) {
    const nameKey = `${id} Nickname`;
    const name =
      translationValue(translations, nameKey) ??
      humanize(trader?.normalizedName) ??
      id;
    byId.set(id, {
      id,
      name,
      normalizedName:
        typeof trader?.normalizedName === 'string' && trader.normalizedName.length > 0
          ? trader.normalizedName
          : name,
    });
  }
  return byId;
}

function buildMaps(rawMaps, translations) {
  const byId = new Map();
  for (const [id, map] of Object.entries(rawMaps ?? {})) {
    const name =
      translationValue(translations, map?.name) ??
      humanize(map?.normalizedName) ??
      id;
    byId.set(id, {
      id,
      name,
      normalizedName:
        typeof map?.normalizedName === 'string' && map.normalizedName.length > 0
          ? map.normalizedName
          : name,
    });
  }
  return byId;
}

function buildItemNames(translations) {
  // Translation payloads are flat key -> value maps: "<id> Name" / "<id> ShortName".
  return translations ?? {};
}

function resolveItemRef(itemId, rawItems, names) {
  const raw = rawItems[itemId] ?? null;
  const translatedName = translationValue(names, `${itemId} Name`);
  const translatedShort = translationValue(names, `${itemId} ShortName`);
  const fallbackName = humanize(raw?.normalizedName) || itemId;
  const name = translatedName ?? fallbackName;
  const shortName = translatedShort ?? name;
  const iconLink =
    typeof raw?.iconLink === 'string' && raw.iconLink.length > 0
      ? raw.iconLink
      : `${ICON_BASE}/${itemId}-icon.webp`;
  const gridImageLink =
    typeof raw?.gridImageLink === 'string' && raw.gridImageLink.length > 0
      ? raw.gridImageLink
      : `${ICON_BASE}/${itemId}-grid-image.webp`;
  return {
    id: itemId,
    name,
    shortName,
    iconLink,
    gridImageLink,
  };
}

function collectTaskItemIds(task) {
  const ids = new Set();
  for (const objective of task?.objectives ?? []) {
    if (Array.isArray(objective?.items)) {
      for (const id of objective.items) if (typeof id === 'string') ids.add(id);
    }
    for (const key of ['usingWeapon', 'usingWeaponMods']) {
      const values = objective?.[key];
      if (Array.isArray(values)) {
        for (const id of values) if (typeof id === 'string') ids.add(id);
      }
    }
  }
  for (const unlock of task?.finishRewards?.offerUnlock ?? []) {
    if (typeof unlock?.item === 'string') ids.add(unlock.item);
  }
  return ids;
}

function buildTaskPayload(task, context) {
  const { rawTasks, taskNames, traders, maps } = context;
  const traderId = typeof task.trader === 'string' ? task.trader : null;
  const trader = traderId ? traders.get(traderId) ?? null : null;
  const mapId = typeof task.map === 'string' ? task.map : null;
  const map = mapId ? maps.get(mapId) ?? null : null;

  const objectives = (task.objectives ?? [])
    .map((objective, index) => {
      const itemIds = [];
      if (Array.isArray(objective?.items)) {
        for (const id of objective.items) {
          if (typeof id === 'string' && !itemIds.includes(id)) itemIds.push(id);
        }
      }
      for (const key of ['usingWeapon', 'usingWeaponMods']) {
        if (Array.isArray(objective?.[key])) {
          for (const id of objective[key]) {
            if (typeof id === 'string' && !itemIds.includes(id)) itemIds.push(id);
          }
        }
      }
      return {
        id:
          typeof objective?.id === 'string'
            ? objective.id
            : `${task.id}-objective-${index + 1}`,
        type: typeof objective?.type === 'string' ? objective.type : 'unknown',
        description: translationValue(taskNames, objective?.description) ?? '',
        optional: objective?.optional === true,
        itemIds,
        count: typeof objective?.count === 'number' ? objective.count : null,
        foundInRaid: objective?.foundInRaid === true,
      };
    })
    .filter((objective) => objective.id.length > 0);

  const unlocks = (task.finishRewards?.offerUnlock ?? [])
    .map((unlock) => {
      const itemId = typeof unlock?.item === 'string' ? unlock.item : null;
      if (!itemId) return null;
      const unlockTraderId =
        typeof unlock?.trader === 'string' ? unlock.trader : traderId;
      return {
        itemId,
        trader: unlockTraderId ? traders.get(unlockTraderId) ?? null : null,
        level: typeof unlock?.level === 'number' ? unlock.level : 1,
      };
    })
    .filter(Boolean);

  const traderStanding = (task.finishRewards?.traderStanding ?? [])
    .map((entry) => {
      const standing = typeof entry?.standing === 'number' ? entry.standing : null;
      if (standing === null) return null;
      const standingTraderId = typeof entry?.trader === 'string' ? entry.trader : null;
      const standingTrader = standingTraderId
        ? traders.get(standingTraderId) ?? null
        : null;
      return {
        trader: { name: standingTrader?.name ?? '—' },
        standing,
      };
    })
    .filter(Boolean);

  const requirements = (task.taskRequirements ?? [])
    .map((requirement) => {
      const requiredId =
        typeof requirement?.task === 'string' ? requirement.task : null;
      if (!requiredId) return null;
      const requiredTask = rawTasks[requiredId] ?? null;
      return {
        task: {
          id: requiredId,
          name: resolveName(
            taskNames,
            requiredTask?.name,
            humanize(requiredTask?.normalizedName) || requiredId,
            requiredId,
          ),
        },
        status: normalizeStatus(requirement?.status),
      };
    })
    .filter(Boolean);

  return {
    id: task.id,
    name: resolveName(
      taskNames,
      task.name,
      humanize(task.normalizedName) || task.id,
      task.id,
    ),
    minPlayerLevel: typeof task.minPlayerLevel === 'number' ? task.minPlayerLevel : 0,
    kappaRequired: task.kappaRequired === true,
    lightkeeperRequired: task.lightkeeperRequired === true,
    trader,
    map,
    taskRequirements: requirements,
    objectives,
    unlocks,
    traderStanding,
  };
}

function buildItemPayload(itemId, context) {
  const { rawItems, names, traders } = context;
  const ref = resolveItemRef(itemId, rawItems, names);
  const raw = rawItems[itemId] ?? null;
  const cashOffers = (raw?.buyFromTrader ?? [])
    .map((offer) => {
      const traderId = typeof offer?.trader === 'string' ? offer.trader : null;
      const trader = traderId ? traders.get(traderId) ?? null : null;
      const price = typeof offer?.price === 'number' ? offer.price : null;
      return {
        traderId: traderId ?? '',
        traderName: trader?.name ?? '—',
        traderNormalized: trader?.normalizedName ?? '',
        price,
        currency: typeof offer?.currency === 'string' ? offer.currency : 'RUB',
        minTraderLevel:
          typeof offer?.minTraderLevel === 'number' ? offer.minTraderLevel : 1,
      };
    })
    .filter((offer) => offer.traderId.length > 0);

  return {
    ...ref,
    types: Array.isArray(raw?.types)
      ? raw.types.filter((type) => typeof type === 'string')
      : [],
    cashOffers,
  };
}

function buildBarterPayload(barter, context) {
  const { traders } = context;
  const requiredItems = (barter.requiredItems ?? [])
    .map((entry) => {
      const itemId = typeof entry?.item === 'string' ? entry.item : null;
      if (!itemId) return null;
      return {
        itemId,
        count: typeof entry?.count === 'number' ? entry.count : 1,
      };
    })
    .filter(Boolean);

  const offeredItemId =
    typeof barter.offeredItem?.item === 'string' ? barter.offeredItem.item : null;
  if (!offeredItemId || requiredItems.length === 0) return null;

  const traderId = typeof barter.trader === 'string' ? barter.trader : null;
  const trader = traderId ? traders.get(traderId) ?? null : null;

  return {
    id: barter.id,
    traderId: traderId ?? '',
    traderName: trader?.name ?? '—',
    traderNormalized: trader?.normalizedName ?? '',
    level: typeof barter.minTraderLevel === 'number' ? barter.minTraderLevel : 1,
    requiredItems,
    offeredItemId,
    offeredCount:
      typeof barter.offeredItem?.count === 'number' ? barter.offeredItem.count : 1,
  };
}

function buildAmmoPayload(rawItems, context) {
  const ammo = [];
  for (const [id, raw] of Object.entries(rawItems)) {
    const properties = raw?.properties;
    if (!properties || properties.propertiesType !== 'ItemPropertiesAmmo') continue;
    const ref = resolveItemRef(id, rawItems, context.names);
    ammo.push({
      item: ref,
      caliber: typeof properties.caliber === 'string' ? properties.caliber : '—',
      penetrationPower:
        typeof properties.penetrationPower === 'number'
          ? properties.penetrationPower
          : null,
      damage: typeof properties.damage === 'number' ? properties.damage : null,
    });
  }
  ammo.sort((a, b) => a.item.name.localeCompare(b.item.name));
  return ammo;
}

async function writeJsonAtomic(filePath, value) {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  try {
    await rename(tempPath, filePath);
  } catch {
    // Windows can refuse to rename over an existing file.
    await rm(filePath, { force: true });
    await rename(tempPath, filePath);
  }
}

async function fileSizeLabel(filePath) {
  try {
    const info = await stat(filePath);
    return `${(info.size / 1024).toFixed(1)} KiB`;
  } catch {
    return '—';
  }
}

async function main() {
  const { langs } = parseArgs(process.argv.slice(2));

  console.log(
    `[fetch-data] json.tarkov.dev (${GAME_MODE}) から静的データを取得します: ${langs.join(', ')}`,
  );

  // Raw datasets are shared by both languages.
  const [tasksPayload, itemsPayload, tradersPayload, mapsPayload, bartersPayload] =
    await Promise.all([
      fetchJson('tasks'),
      fetchJson('items'),
      fetchJson('traders'),
      fetchJson('maps'),
      fetchJson('barters'),
    ]);

  const rawTasks = tasksPayload?.data?.tasks;
  const rawItems = itemsPayload?.data?.items;
  const rawTraders = tradersPayload?.data;
  const rawMaps = mapsPayload?.data?.maps;
  const rawBarters = Array.isArray(bartersPayload?.data) ? bartersPayload.data : [];

  if (!rawTasks || Object.keys(rawTasks).length === 0) {
    throw new Error('tasks が 0 件でした。API 応答を破損扱いにして書き込みを中止します。');
  }
  if (!rawItems || Object.keys(rawItems).length === 0) {
    throw new Error('items が 0 件でした。API 応答を破損扱いにして書き込みを中止します。');
  }
  if (!rawTraders || Object.keys(rawTraders).length === 0) {
    throw new Error('traders が 0 件でした。API 応答を破損扱いにして書き込みを中止します。');
  }
  if (rawBarters.length === 0) {
    throw new Error('barters が 0 件でした。API 応答を破損扱いにして書き込みを中止します。');
  }

  const generatedAt = Date.now();
  const failures = [];

  // Item names are kept in English for every language; only task/trader/map
  // text is localized per language.
  const itemsEnTranslation = await fetchJson('items_en');
  const itemNames = buildItemNames(itemsEnTranslation?.data ?? {});

  for (const lang of langs) {
    console.log(`[fetch-data] ${lang.toUpperCase()} 生成中…`);
    try {
      const [tasksTranslation, tradersTranslation, mapsTranslation] = await Promise.all([
        fetchJson(`tasks_${lang}`),
        fetchJson(`traders_${lang}`),
        fetchJson(`maps_${lang}`),
      ]);

      const taskNames = tasksTranslation?.data ?? {};
      const names = itemNames;
      const traders = buildTraders(rawTraders, tradersTranslation?.data ?? {});
      const maps = buildMaps(rawMaps, mapsTranslation?.data ?? {});

      const context = {
        language: lang,
        rawTasks,
        rawItems,
        taskNames,
        names,
        traders,
        maps,
        rawBarters,
      };

      const taskItems = new Set();
      for (const task of Object.values(rawTasks)) {
        for (const id of collectTaskItemIds(task)) taskItems.add(id);
      }

      const relevantBarters = [];
      for (const barter of rawBarters) {
        const offeredId =
          typeof barter?.offeredItem?.item === 'string' ? barter.offeredItem.item : null;
        const requiredIds = (barter.requiredItems ?? [])
          .map((entry) => (typeof entry?.item === 'string' ? entry.item : null))
          .filter(Boolean);
        const touchesTaskItem =
          (offeredId && taskItems.has(offeredId)) ||
          requiredIds.some((id) => taskItems.has(id));
        if (!touchesTaskItem) continue;
        relevantBarters.push(barter);
        if (offeredId) taskItems.add(offeredId);
        for (const id of requiredIds) taskItems.add(id);
      }

      const tasks = Object.values(rawTasks)
        .map((task) => buildTaskPayload(task, context))
        .filter((task) => task.id && task.name)
        .sort((a, b) => a.name.localeCompare(b.name, lang));

      const items = Array.from(taskItems)
        .filter((id) => typeof id === 'string' && id.length > 0)
        .sort()
        .map((id) => buildItemPayload(id, context));

      const barters = relevantBarters
        .map((barter) => buildBarterPayload(barter, context))
        .filter(Boolean);

      const ammo = buildAmmoPayload(rawItems, context);

      const tasksPath = join(OUTPUT_DIR, `tasks-${lang}.json`);
      const itemsPath = join(OUTPUT_DIR, `items-${lang}.json`);
      const bartersPath = join(OUTPUT_DIR, `barters-${lang}.json`);
      const ammoPath = join(OUTPUT_DIR, `ammo-${lang}.json`);

      await writeJsonAtomic(tasksPath, {
        version: 2,
        lang,
        generatedAt,
        source: `${API_BASE}/${GAME_MODE}/tasks`,
        tasks,
      });
      await writeJsonAtomic(itemsPath, {
        version: 1,
        lang,
        generatedAt,
        source: `${API_BASE}/${GAME_MODE}/items`,
        items,
      });
      await writeJsonAtomic(bartersPath, {
        version: 1,
        lang,
        generatedAt,
        source: `${API_BASE}/${GAME_MODE}/barters`,
        barters,
      });
      await writeJsonAtomic(ammoPath, {
        version: 2,
        lang,
        generatedAt,
        source: `${API_BASE}/${GAME_MODE}/items`,
        ammo,
      });

      console.log(
        `[fetch-data] ${lang.toUpperCase()} 保存完了: ${tasks.length} tasks (${await fileSizeLabel(
          tasksPath,
        )}), ${items.length} items (${await fileSizeLabel(
          itemsPath,
        )}), ${barters.length} barters (${await fileSizeLabel(
          bartersPath,
        )}), ${ammo.length} ammo (${await fileSizeLabel(ammoPath)})`,
      );
    } catch (error) {
      failures.push({ lang, error });
      console.error(
        `[fetch-data] ${lang.toUpperCase()} の生成に失敗しました。既存の ${lang} 静的JSONは変更していません。`,
      );
      console.error(`[fetch-data] 原因: ${error?.message ?? String(error)}`);
    }
  }

  if (failures.length > 0) {
    console.error(
      `[fetch-data] ${failures.length} 言語で失敗しました。アプリは既存の静的JSONまたは同梱フォールバックで動作を継続できます。`,
    );
    console.error(
      '[fetch-data] json.tarkov.dev の一時停止・レート制限・ネットワーク遮断の可能性があります。時間を置いて再実行してください。',
    );
    process.exitCode = 1;
    return;
  }

  console.log('[fetch-data] すべての静的JSONを更新しました。');
}

main().catch((error) => {
  console.error(`[fetch-data] 予期しないエラー: ${error?.stack ?? String(error)}`);
  process.exitCode = 1;
});

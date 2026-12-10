#!/usr/bin/env node
/**
 * Pre-generates the static TarkovOps data bundle from tarkov.dev.
 *
 * Usage:
 *   npm run fetch-data
 *   npm run fetch-data -- --lang ja
 *
 * Outputs (only replaced after a successful fetch):
 *   public/data/tasks-ja.json
 *   public/data/tasks-en.json
 *   public/data/ammo-ja.json
 *   public/data/ammo-en.json
 *
 * If the API is unavailable, existing files are left untouched and the
 * command exits with a non-zero status and a readable error message.
 */

import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_ENDPOINT = 'https://api.tarkov.dev/graphql';
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;
const LANGS = ['ja', 'en'];

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUTPUT_DIR = join(ROOT, 'public', 'data');

const QUERY = /* GraphQL */ `
  query TarkovOpsStaticData($lang: LanguageCode!) {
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

async function fetchLanguage(lang) {
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'TarkovOps/0.1 static-data-generator',
        },
        body: JSON.stringify({
          query: QUERY,
          variables: { lang },
          operationName: 'TarkovOpsStaticData',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const payload = await response.json();
      if (payload?.errors?.length) {
        const messages = payload.errors
          .map((entry) => (typeof entry?.message === 'string' ? entry.message : JSON.stringify(entry)))
          .join(' / ');
        throw new Error(`GraphQL error: ${messages}`);
      }

      const data = payload?.data;
      if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.ammo)) {
        throw new Error('レスポンスに tasks / ammo 配列が含まれていません。');
      }
      if (data.tasks.length === 0) {
        throw new Error('タスクが 0 件でした。API 応答を破損扱いにして書き込みを中止します。');
      }

      return { tasks: data.tasks, ammo: data.ammo };
    } catch (error) {
      lastError = error;
      const label = error?.name === 'AbortError' ? 'タイムアウト' : error?.message ?? String(error);
      if (attempt < MAX_ATTEMPTS) {
        const wait = attempt * 2_000;
        console.warn(
          `[fetch-data] ${lang.toUpperCase()} 取得失敗 (${attempt}/${MAX_ATTEMPTS}): ${label} — ${wait / 1000}秒後に再試行します。`,
        );
        await sleep(wait);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('不明な取得エラー');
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
  const failures = [];

  console.log(`[fetch-data] tarkov.dev から静的データを取得します: ${langs.join(', ')}`);

  for (const lang of langs) {
    console.log(`[fetch-data] ${lang.toUpperCase()} 取得中…`);
    try {
      const { tasks, ammo } = await fetchLanguage(lang);
      const generatedAt = Date.now();
      const tasksPath = join(OUTPUT_DIR, `tasks-${lang}.json`);
      const ammoPath = join(OUTPUT_DIR, `ammo-${lang}.json`);

      await writeJsonAtomic(tasksPath, {
        version: 1,
        lang,
        generatedAt,
        source: API_ENDPOINT,
        tasks,
      });
      await writeJsonAtomic(ammoPath, {
        version: 1,
        lang,
        generatedAt,
        source: API_ENDPOINT,
        ammo,
      });

      console.log(
        `[fetch-data] ${lang.toUpperCase()} 保存完了: ${tasks.length} tasks (${await fileSizeLabel(
          tasksPath,
        )}), ${ammo.length} ammo (${await fileSizeLabel(ammoPath)})`,
      );
    } catch (error) {
      failures.push({ lang, error });
      console.error(
        `[fetch-data] ${lang.toUpperCase()} の取得に失敗しました。既存の tasks-${lang}.json / ammo-${lang}.json は変更していません。`,
      );
      console.error(`[fetch-data] 原因: ${error?.message ?? String(error)}`);
    }
  }

  if (failures.length > 0) {
    console.error(
      `[fetch-data] ${failures.length} 言語で失敗しました。アプリは既存の静的JSONまたは同梱フォールバックで動作を継続できます。`,
    );
    console.error(
      '[fetch-data] tarkov.dev の一時停止・レート制限・ネットワーク遮断の可能性があります。時間を置いて再実行してください。',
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

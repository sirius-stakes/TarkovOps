#!/usr/bin/env node
/**
 * Quick verification for phase 1-A'3a reverse-lookup fixes.
 *
 * Reads public/data/*.json, builds the unlock/required indexes with the same
 * exact-match priority rules used by the app, and reports any mismatches.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = join(ROOT, 'public', 'data');

const PRIORITY_ITEMS = [
  {
    id: 'ammunition-case',
    matchIds: ['5aafbde786f774389d0cbc0f'],
    matchNames: ['Ammunition case'],
  },
  {
    id: 'documents-case',
    matchIds: ['590c60fc86f77412b13fddcf'],
    matchNames: ['Document case'],
  },
  {
    id: 'injector-case',
    matchIds: ['619cbf7d23893217ec30b689'],
    matchNames: ['Injector case'],
  },
  {
    id: 'keytool',
    matchIds: ['59fafd4b86f7745ca07e1232'],
    matchNames: ['Key tool'],
  },
  {
    id: 'ammo-545-pp',
    matchIds: ['56dff2ced2720bb4668b4567'],
    matchNames: ['5.45x39mm PP gs'],
  },
  {
    id: 'ammo-556-m856a1',
    matchIds: ['59e6906286f7746c9f75e847'],
    matchNames: ['5.56x45mm M856A1'],
  },
  {
    id: 'ledx',
    matchIds: ['5c0530ee86f774697952d952'],
    matchNames: ['LEDX Skin Transilluminator'],
  },
  {
    id: 'gpu',
    matchIds: ['57347ca924597744596b4e71'],
    matchNames: ['Graphics card'],
  },
  {
    id: 'intel-folder',
    matchIds: ['5c12613b86f7743bbe2c3f76'],
    matchNames: ['Intelligence folder'],
  },
  {
    id: 'secure-flash-drive',
    matchIds: ['590c621186f774138d11ea29'],
    matchNames: ['Secure Flash drive'],
  },
];

const byId = new Map(PRIORITY_ITEMS.flatMap((p) => p.matchIds.map((id) => [id, p])));
const byName = new Map(
  PRIORITY_ITEMS.flatMap((p) => p.matchNames.map((name) => [name.trim().toLowerCase(), p])),
);

function matchPriority(itemId, itemName) {
  if (itemId && byId.has(itemId)) return byId.get(itemId);
  if (itemName) return byName.get(itemName.trim().toLowerCase()) ?? null;
  return null;
}

async function loadJson(name) {
  const raw = await readFile(join(DATA_DIR, name), 'utf8');
  return JSON.parse(raw);
}

function normalizedKey(name) {
  return name.trim().toLowerCase();
}

function buildUnlockIndex(tasks, itemById) {
  const byKey = new Map();
  for (const task of tasks) {
    for (const unlock of task.unlocks ?? []) {
      const item = itemById.get(unlock.itemId);
      if (!item) continue;
      const key = normalizedKey(item.name);
      let entry = byKey.get(key);
      if (!entry) {
        entry = {
          key,
          itemId: item.id,
          itemName: item.name,
          shortName: item.shortName,
          priority: matchPriority(item.id, item.name),
          sources: [],
        };
        byKey.set(key, entry);
      }
      if (!entry.sources.some((s) => s.taskId === task.id)) {
        entry.sources.push({ taskId: task.id, taskName: task.name });
      }
    }
  }
  return Array.from(byKey.values());
}

function buildRequiredIndex(tasks, itemById) {
  const byKey = new Map();
  for (const task of tasks) {
    for (const objective of task.objectives ?? []) {
      for (const itemId of objective.itemIds ?? []) {
        const item = itemById.get(itemId);
        if (!item) continue;
        const key = normalizedKey(item.name);
        let entry = byKey.get(key);
        if (!entry) {
          entry = {
            key,
            itemId: item.id,
            itemName: item.name,
            shortName: item.shortName,
            priority: matchPriority(item.id, item.name),
            sources: [],
          };
          byKey.set(key, entry);
        }
        if (!entry.sources.some((s) => s.taskId === task.id)) {
          entry.sources.push({ taskId: task.id, taskName: task.name });
        }
      }
    }
  }
  return Array.from(byKey.values());
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function hasJapanese(text) {
  return /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(text);
}

function formatResult(entry, kind) {
  return `  [${kind}] ${entry.itemName} (${entry.shortName}) id=${entry.itemId} sources=${entry.sources.length}${entry.priority ? ` priority=${entry.priority.id}` : ''}`;
}

async function main() {
  const tasks = await loadJson('tasks-en.json');
  const items = await loadJson('items-en.json');
  const itemById = new Map(items.items.map((item) => [item.id, item]));

  const unlocks = buildUnlockIndex(tasks.tasks, itemById);
  const required = buildRequiredIndex(tasks.tasks, itemById);

  const checks = [
    { name: 'PMAG D60', id: '59c1383d86f774290a37e0ca' },
    { name: 'ACS', id: '67f90180f07898267b0a4ed7' },
    { name: 'MOE', shortName: 'MOE' },
    { name: 'PRS GEN3', shortName: 'PRS GEN3' },
  ];

  console.log('--- unlock index sample ---');
  for (const check of checks) {
    const entry = unlocks.find(
      (e) => e.itemId === check.id || (check.shortName && e.shortName === check.shortName),
    );
    if (entry) {
      console.log(formatResult(entry, 'UNLOCK'));
      assert(
        !entry.itemName.includes('グラフィックカード') && !entry.itemName.includes('Graphics card'),
        `${entry.itemName} is mislabeled as Graphics card`,
      );
    }
  }

  console.log('--- required index sample ---');
  for (const check of checks) {
    const entry = required.find(
      (e) => e.itemId === check.id || (check.shortName && e.shortName === check.shortName),
    );
    if (entry) {
      console.log(formatResult(entry, 'REQUIRED'));
      assert(
        !entry.itemName.includes('グラフィックカード') && !entry.itemName.includes('Graphics card'),
        `${entry.itemName} is mislabeled as Graphics card`,
      );
    }
  }

  console.log('--- priority unlocks ---');
  const priorityUnlocks = unlocks.filter((e) => e.priority);
  for (const entry of priorityUnlocks) {
    console.log(formatResult(entry, 'PRIORITY'));
    assert(entry.sources.length > 0, `${entry.itemName} has no unlocking task`);
  }

  const ammoCase = unlocks.find((e) => e.itemId === '5aafbde786f774389d0cbc0f');
  assert(ammoCase, 'Ammunition case not found in unlock index');
  assert(ammoCase.sources.length > 0, 'Ammunition case has no unlocking task');
  console.log(formatResult(ammoCase, 'AMMOCASE'));

  // These rounds are required items in the current dataset rather than
  // offerUnlock rewards; verify them in the required index.
  const pp = required.find((e) => e.itemId === '56dff2ced2720bb4668b4567');
  const m856a1 = required.find((e) => e.itemId === '59e6906286f7746c9f75e847');
  assert(pp, '5.45x39mm PP gs not found in required index');
  assert(m856a1, '5.56x45mm M856A1 not found in required index');
  assert(pp.sources.length > 0, '5.45x39mm PP gs has no requiring task');
  assert(m856a1.sources.length > 0, '5.56x45mm M856A1 has no requiring task');
  console.log(formatResult(pp, 'AMMO-REQ'));
  console.log(formatResult(m856a1, 'AMMO-REQ'));

  const graphicsCard = unlocks.find((e) => e.itemId === '57347ca924597744596b4e71');
  if (graphicsCard) {
    console.log(formatResult(graphicsCard, 'GPU'));
  }

  for (const entry of [...unlocks, ...required]) {
    assert(
      !hasJapanese(entry.itemName),
      `${entry.itemName} contains Japanese characters; item names must stay in English`,
    );
  }

  console.log(`\nOK: ${unlocks.length} unlock entries, ${required.length} required entries checked.`);
}

main().catch((error) => {
  console.error(error?.message ?? String(error));
  process.exitCode = 1;
});

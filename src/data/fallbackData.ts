import type { Lang, RawAmmo, RawTask } from '../types/tarkov';
import { TRADER_META, type TraderKey } from '../types/userState';

/**
 * Static fallback dataset.
 *
 * tarkov.dev can be unreachable (maintenance, rate limiting, offline use).
 * The task flow must still be usable, so a small hand-curated slice of the
 * early/mid-game task graph is bundled. It is always labelled as fallback
 * data in the UI; the live API replaces it as soon as a sync succeeds.
 */

type L = { ja: string; en: string };

interface MapDef {
  key: string;
  name: L;
}

const MAPS: Record<string, MapDef> = {
  customs: { key: 'customs', name: { ja: 'カスタム', en: 'Customs' } },
  woods: { key: 'woods', name: { ja: 'ウッズ', en: 'Woods' } },
  reserve: { key: 'reserve', name: { ja: 'リザーブ', en: 'Reserve' } },
  interchange: { key: 'interchange', name: { ja: 'インター', en: 'Interchange' } },
  streets: { key: 'streets', name: { ja: 'ストリート', en: 'Streets of Tarkov' } },
};

interface ObjectiveDef {
  text: L;
  item?: { name: L; short: string };
  count?: number;
  foundInRaid?: boolean;
  optional?: boolean;
}

interface UnlockDef {
  item: L;
  short?: string;
  categories?: string[];
  trader: TraderKey;
  level: number;
}

interface TaskDef {
  id: string;
  name: L;
  trader: TraderKey;
  map?: keyof typeof MAPS;
  level: number;
  kappa?: boolean;
  lightkeeper?: boolean;
  prereqs?: string[];
  objectives: ObjectiveDef[];
  unlocks?: UnlockDef[];
  standing?: number;
}

const T = (ja: string, en: string): L => ({ ja, en });

const TASKS: TaskDef[] = [
  {
    id: 'fallback-debut',
    name: T('初めての仕事', 'Debut'),
    trader: 'prapor',
    map: 'customs',
    level: 1,
    objectives: [
      { text: T('Scav を5体撃破する', 'Eliminate 5 Scavs') },
      {
        text: T('MP-133 12ga ショットガンを2丁納品する', 'Hand over 2 MP-133 12ga shotguns'),
        item: { name: T('MP-133 12ga ショットガン', 'MP-133 12ga shotgun'), short: 'MP-133' },
        count: 2,
      },
    ],
    standing: 0.03,
  },
  {
    id: 'fallback-checking',
    name: T('状況確認', 'Checking'),
    trader: 'prapor',
    map: 'customs',
    level: 1,
    prereqs: ['fallback-debut'],
    objectives: [
      {
        text: T('セキュアフラッシュドライブを2個 FiR で納品する', 'Hand over 2 Secure Flash drives found in raid'),
        item: { name: T('セキュアフラッシュドライブ', 'Secure Flash drive'), short: 'Flash drive' },
        count: 2,
        foundInRaid: true,
      },
      { text: T('カスタムの寮2階で手がかりを探す', 'Search the dorms second floor for clues') },
    ],
    unlocks: [
      {
        item: T('AK-74N 5.45x39 アサルトライフル', 'AK-74N 5.45x39 assault rifle'),
        short: 'AK-74N',
        categories: ['Weapon'],
        trader: 'prapor',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-shootout-picnic',
    name: T('ピクニックの銃撃戦', 'Shootout Picnic'),
    trader: 'prapor',
    map: 'woods',
    level: 2,
    prereqs: ['fallback-debut'],
    objectives: [
      { text: T('ウッズのUSECキャンプを偵察する', 'Recon the USEC camp in Woods') },
      { text: T('現場のScavを4体排除する', 'Eliminate 4 Scavs at the camp') },
    ],
  },
  {
    id: 'fallback-search-mission',
    name: T('捜索任務', 'Search Mission'),
    trader: 'prapor',
    map: 'woods',
    level: 3,
    prereqs: ['fallback-checking'],
    objectives: [
      { text: T('墜落した輸送車両を発見する', 'Locate the crashed convoy') },
      { text: T('周辺の敵を排除する', 'Clear the surrounding hostiles') },
    ],
  },
  {
    id: 'fallback-delivery-past',
    name: T('過去からの配達物', 'Delivery from the Past'),
    trader: 'prapor',
    map: 'customs',
    level: 4,
    prereqs: ['fallback-checking', 'fallback-search-mission'],
    objectives: [
      {
        text: T('ミリタリーパワーフィルターを1個 FiR で納品する', 'Hand over 1 Military power filter found in raid'),
        item: { name: T('ミリタリーパワーフィルター', 'Military power filter'), short: 'Power filter' },
        count: 1,
        foundInRaid: true,
      },
      { text: T('工場の指定ポイントに書類を設置する', 'Plant the documents at the factory checkpoint') },
    ],
    unlocks: [
      {
        item: T('PB 9x18PM ピストル', 'PB 9x18PM pistol'),
        short: 'PB',
        categories: ['Weapon'],
        trader: 'prapor',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-grenadier',
    name: T('グレネーダー', 'Grenadier'),
    trader: 'prapor',
    map: 'customs',
    level: 5,
    prereqs: ['fallback-debut'],
    objectives: [{ text: T('グレネードでPMCを12体撃破する', 'Eliminate 12 PMCs with grenades') }],
  },
  {
    id: 'fallback-bunker',
    name: T('地下壕', 'The Bunker'),
    trader: 'prapor',
    map: 'reserve',
    level: 10,
    prereqs: ['fallback-delivery-past'],
    objectives: [
      {
        text: T('ミリタリーケーブルを3個 FiR で納品する', 'Hand over 3 Military cables found in raid'),
        item: { name: T('ミリタリーケーブル', 'Military cable'), short: 'Cable' },
        count: 3,
        foundInRaid: true,
      },
      { text: T('リザーブの地下区画を調査する', 'Investigate the Reserve bunker') },
    ],
    unlocks: [
      {
        item: T('弾薬ケース', 'Ammunition case'),
        short: 'Ammo case',
        categories: ['Container'],
        trader: 'prapor',
        level: 4,
      },
    ],
  },
  {
    id: 'fallback-shortage',
    name: T('物資不足', 'Shortage'),
    trader: 'therapist',
    map: 'customs',
    level: 1,
    objectives: [
      {
        text: T('Salewa ファーストエイドキットを2個納品する', 'Hand over 2 Salewa first aid kits'),
        item: { name: T('Salewa ファーストエイドキット', 'Salewa first aid kit'), short: 'Salewa' },
        count: 2,
      },
    ],
    standing: 0.03,
  },
  {
    id: 'fallback-sanitary-1',
    name: T('衛生基準 - パート1', 'Sanitary Standards - Part 1'),
    trader: 'therapist',
    map: 'interchange',
    level: 2,
    prereqs: ['fallback-shortage'],
    objectives: [
      {
        text: T('ガスマスクを1個納品する', 'Hand over 1 gas mask'),
        item: { name: T('GP-5 ガスマスク', 'GP-5 gas mask'), short: 'GP-5' },
        count: 1,
      },
    ],
  },
  {
    id: 'fallback-car-repair',
    name: T('車両修理', 'Car Repair'),
    trader: 'therapist',
    map: 'customs',
    level: 3,
    prereqs: ['fallback-shortage'],
    objectives: [
      {
        text: T('カーバッテリーを2個 FiR で納品する', 'Hand over 2 Car batteries found in raid'),
        item: { name: T('カーバッテリー', 'Car battery'), short: 'Battery' },
        count: 2,
        foundInRaid: true,
      },
      { text: T('車両整備区画を訪れる', 'Visit the vehicle repair area') },
    ],
  },
  {
    id: 'fallback-private-clinic',
    name: T('プライベートクリニック', 'Private Clinic'),
    trader: 'therapist',
    map: 'woods',
    level: 10,
    kappa: true,
    prereqs: ['fallback-car-repair', 'fallback-sanitary-1'],
    objectives: [
      {
        text: T('眼科用検査機器を1個 FiR で納品する', 'Hand over 1 Ophthalmoscope found in raid'),
        item: { name: T('眼科用検査機器', 'Ophthalmoscope'), short: 'Ophthalmoscope' },
        count: 1,
        foundInRaid: true,
      },
      {
        text: T('LEDX を1個 FiR で納品する', 'Hand over 1 LEDX found in raid'),
        item: { name: T('LEDX 皮膚透過照明装置', 'LEDX Skin Transilluminator'), short: 'LEDX' },
        count: 1,
        foundInRaid: true,
      },
    ],
    unlocks: [
      {
        item: T('Grizzly 救急キット', 'Grizzly first aid kit'),
        short: 'Grizzly',
        categories: ['Medication'],
        trader: 'therapist',
        level: 3,
      },
    ],
  },
  {
    id: 'fallback-colleague-1',
    name: T('同僚 - パート1', 'Colleague - Part 1'),
    trader: 'therapist',
    map: 'streets',
    level: 12,
    prereqs: ['fallback-private-clinic'],
    objectives: [
      { text: T('ストリートの診療所を調査する', 'Investigate the clinic in Streets of Tarkov') },
    ],
    unlocks: [
      {
        item: T('ドキュメントケース', 'Documents case'),
        short: 'Docs case',
        categories: ['Container'],
        trader: 'therapist',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-supplier',
    name: T('納品業者', 'Supplier'),
    trader: 'skier',
    map: 'customs',
    level: 1,
    objectives: [
      { text: T('スキアの取引先を訪れる', 'Meet Skier’s contact') },
      {
        text: T('ナイフを1本納品する', 'Hand over 1 knife'),
        item: { name: T('ナイフ', 'Knife'), short: 'Knife' },
        count: 1,
      },
    ],
    standing: 0.02,
  },
  {
    id: 'fallback-extortionist',
    name: T('恐喝者', 'The Extortionist'),
    trader: 'skier',
    map: 'customs',
    level: 2,
    prereqs: ['fallback-supplier'],
    objectives: [{ text: T('恐喝者のアジトから品物を回収する', 'Retrieve the goods from the extortionist’s hideout') }],
    unlocks: [
      {
        item: T('キーツール', 'Keytool'),
        short: 'Keytool',
        categories: ['Container'],
        trader: 'skier',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-friend-west-1',
    name: T('西の友人 - パート1', 'Friend from the West - Part 1'),
    trader: 'peacekeeper',
    map: 'customs',
    level: 3,
    objectives: [
      {
        text: T('ドルを1万ドル納品する', 'Hand over 10,000 USD'),
        item: { name: T('現金（ドル）', 'Cash (USD)'), short: 'USD' },
        count: 10000,
      },
      { text: T('USEC を3体撃破する', 'Eliminate 3 USECs') },
    ],
    standing: 0.04,
  },
  {
    id: 'fallback-fishing-gear',
    name: T('釣り具', 'Fishing Gear'),
    trader: 'peacekeeper',
    map: 'woods',
    level: 4,
    prereqs: ['fallback-friend-west-1'],
    objectives: [
      { text: T('ウッズの湖岸を捜索する', 'Search the Woods lake shore') },
      {
        text: T('釣り竿を1本納品する', 'Hand over 1 fishing rod'),
        item: { name: T('釣り竿', 'Fishing rod'), short: 'Rod' },
        count: 1,
      },
    ],
    unlocks: [
      {
        item: T('5.56x45mm M856A1', '5.56x45mm M856A1'),
        short: 'M856A1',
        categories: ['Ammo'],
        trader: 'peacekeeper',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-gunsmith-1',
    name: T('ガンスミス - パート1', 'Gunsmith - Part 1'),
    trader: 'mechanic',
    level: 1,
    objectives: [
      {
        text: T('AK-74M ハンドガードを1個納品する', 'Hand over 1 AK-74M handguard'),
        item: { name: T('AK-74M ポリマーハンドガード', 'AK-74M polymer handguard'), short: 'AK handguard' },
        count: 1,
      },
    ],
    unlocks: [
      {
        item: T('5.45x39mm PP', '5.45x39mm PP'),
        short: 'PP',
        categories: ['Ammo'],
        trader: 'prapor',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-gunsmith-2',
    name: T('ガンスミス - パート2', 'Gunsmith - Part 2'),
    trader: 'mechanic',
    level: 1,
    prereqs: ['fallback-gunsmith-1'],
    objectives: [
      {
        text: T('MP5 アッパーレシーバーを1個納品する', 'Hand over 1 MP5 upper receiver'),
        item: { name: T('MP5 アッパーレシーバー', 'MP5 upper receiver'), short: 'MP5 upper' },
        count: 1,
      },
    ],
    unlocks: [
      {
        item: T('5.45x39mm BT', '5.45x39mm BT'),
        short: 'BT',
        categories: ['Ammo'],
        trader: 'prapor',
        level: 3,
      },
    ],
  },
  {
    id: 'fallback-gunsmith-3',
    name: T('ガンスミス - パート3', 'Gunsmith - Part 3'),
    trader: 'mechanic',
    level: 2,
    prereqs: ['fallback-gunsmith-2'],
    objectives: [
      {
        text: T('M4A1 アッパーレシーバーを1個納品する', 'Hand over 1 M4A1 upper receiver'),
        item: { name: T('M4A1 アッパーレシーバー', 'M4A1 upper receiver'), short: 'M4 upper' },
        count: 1,
      },
    ],
    unlocks: [
      {
        item: T('5.56x45mm M855A1', '5.56x45mm M855A1'),
        short: 'M855A1',
        categories: ['Ammo'],
        trader: 'peacekeeper',
        level: 3,
      },
    ],
  },
  {
    id: 'fallback-gunsmith-4',
    name: T('ガンスミス - パート4', 'Gunsmith - Part 4'),
    trader: 'mechanic',
    level: 5,
    prereqs: ['fallback-gunsmith-3'],
    objectives: [
      {
        text: T('DVL-10 シャーシを1個納品する', 'Hand over 1 DVL-10 chassis'),
        item: { name: T('DVL-10 シャーシ', 'DVL-10 chassis'), short: 'DVL chassis' },
        count: 1,
      },
    ],
  },
  {
    id: 'fallback-gunsmith-5',
    name: T('ガンスミス - パート5', 'Gunsmith - Part 5'),
    trader: 'mechanic',
    level: 10,
    kappa: true,
    prereqs: ['fallback-gunsmith-4'],
    objectives: [
      {
        text: T('HK 416A5 アッパーレシーバーを1個納品する', 'Hand over 1 HK 416A5 upper receiver'),
        item: { name: T('HK 416A5 アッパーレシーバー', 'HK 416A5 upper receiver'), short: '416 upper' },
        count: 1,
      },
    ],
    unlocks: [
      {
        item: T('弾薬ケース', 'Ammunition case'),
        short: 'Ammo case',
        categories: ['Container'],
        trader: 'mechanic',
        level: 3,
      },
    ],
  },
  {
    id: 'fallback-only-business',
    name: T('ビジネスはビジネス', 'Only Business'),
    trader: 'ragman',
    map: 'customs',
    level: 1,
    objectives: [
      {
        text: T('ゴールドチェーンを5本納品する', 'Hand over 5 Gold chains'),
        item: { name: T('ゴールドチェーン', 'Gold chain'), short: 'Gold chain' },
        count: 5,
      },
    ],
    standing: 0.03,
  },
  {
    id: 'fallback-textile-1',
    name: T('テキスタイル - パート1', 'Textile - Part 1'),
    trader: 'ragman',
    map: 'customs',
    level: 2,
    prereqs: ['fallback-only-business'],
    objectives: [
      {
        text: T('布素材を3個 FiR で納品する', 'Hand over 3 cloth items found in raid'),
        item: { name: T('布素材', 'Cloth'), short: 'Cloth' },
        count: 3,
        foundInRaid: true,
      },
    ],
  },
  {
    id: 'fallback-key-success',
    name: T('成功への鍵', 'The Key to Success'),
    trader: 'ragman',
    map: 'customs',
    level: 3,
    prereqs: ['fallback-only-business'],
    objectives: [
      {
        text: T('寮の鍵を3本 FiR で納品する', 'Hand over 3 dorm keys found in raid'),
        item: { name: T('寮の部屋の鍵', 'Dorm room key'), short: 'Dorm key' },
        count: 3,
        foundInRaid: true,
      },
    ],
    unlocks: [
      {
        item: T('ドキュメントケース', 'Documents case'),
        short: 'Docs case',
        categories: ['Container'],
        trader: 'ragman',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-acquaintance',
    name: T('知り合い', 'Acquaintance'),
    trader: 'jaeger',
    map: 'woods',
    level: 2,
    objectives: [
      {
        text: T('モルヒネ注射器を1本 FiR で納品する', 'Hand over 1 Morphine injector found in raid'),
        item: { name: T('モルヒネ注射器', 'Morphine injector'), short: 'Morphine' },
        count: 1,
        foundInRaid: true,
      },
    ],
    standing: 0.02,
  },
  {
    id: 'fallback-survivalist-path',
    name: T('サバイバリストの道', 'Survivalist Path'),
    trader: 'jaeger',
    map: 'woods',
    level: 5,
    prereqs: ['fallback-acquaintance'],
    objectives: [{ text: T('ウッズで補給物資を3か所回収する', 'Collect supplies from 3 Woods caches') }],
    unlocks: [
      {
        item: T('インジェクターケース', 'Injector case'),
        short: 'Injector case',
        categories: ['Container'],
        trader: 'jaeger',
        level: 2,
      },
    ],
  },
  {
    id: 'fallback-cargo-x-1',
    name: T('カーゴX - パート1', 'Cargo X - Part 1'),
    trader: 'ref',
    map: 'reserve',
    level: 1,
    objectives: [{ text: T('リザーブの貨物エリアを偵察する', 'Recon the Reserve cargo area') }],
    standing: 0.03,
  },
  {
    id: 'fallback-cargo-x-2',
    name: T('カーゴX - パート2', 'Cargo X - Part 2'),
    trader: 'ref',
    map: 'reserve',
    level: 5,
    prereqs: ['fallback-cargo-x-1'],
    objectives: [
      { text: T('貨物コンテナの封を切る', 'Breach the cargo container') },
      { text: T('マーカーを設置する', 'Plant the marker') },
    ],
    unlocks: [
      {
        item: T('インジェクターケース', 'Injector case'),
        short: 'Injector case',
        categories: ['Container'],
        trader: 'ref',
        level: 2,
      },
    ],
  },
];

const TASK_NAME_BY_ID = new Map(TASKS.map((task) => [task.id, task.name]));

function traderRaw(key: TraderKey, lang: Lang) {
  return {
    id: `fallback-trader-${key}`,
    name: TRADER_META[key].name[lang],
    normalizedName: key,
  };
}

function mapRaw(key: keyof typeof MAPS, lang: Lang) {
  const map = MAPS[key];
  return {
    id: `fallback-map-${map.key}`,
    name: map.name[lang],
    normalizedName: map.key,
  };
}

export function buildFallbackTasks(lang: Lang): RawTask[] {
  return TASKS.map((task) => ({
    id: task.id,
    name: task.name[lang],
    minPlayerLevel: task.level,
    kappaRequired: task.kappa ?? false,
    lightkeeperRequired: task.lightkeeper ?? false,
    trader: traderRaw(task.trader, lang),
    map: task.map ? mapRaw(task.map, lang) : null,
    taskRequirements: (task.prereqs ?? []).map((prereqId) => ({
      task: {
        id: prereqId,
        name: TASK_NAME_BY_ID.get(prereqId)?.[lang] ?? prereqId,
      },
      status: ['complete'],
    })),
    objectives: task.objectives.map((objective, index) => ({
      id: `${task.id}-objective-${index + 1}`,
      type: objective.item ? 'giveItem' : 'visit',
      description: objective.text[lang],
      optional: objective.optional ?? false,
      item: objective.item
        ? {
            id: `${task.id}-item-${index + 1}`,
            name: objective.item.name[lang],
            shortName: objective.item.short,
          }
        : null,
      count: objective.count ?? null,
      foundInRaid: objective.foundInRaid ?? false,
    })),
    finishRewards: {
      offerUnlock: (task.unlocks ?? []).map((unlock) => ({
        item: {
          id: `${task.id}-unlock-${unlock.short ?? unlock.item.en}`,
          name: unlock.item[lang],
          shortName: unlock.short ?? unlock.item.en,
          categories: (unlock.categories ?? []).map((name) => ({ name })),
        },
        trader: {
          name: TRADER_META[unlock.trader].name[lang],
          normalizedName: unlock.trader,
        },
        level: unlock.level,
      })),
      traderStanding:
        task.standing !== undefined
          ? [
              {
                trader: { name: TRADER_META[task.trader].name[lang] },
                standing: task.standing,
              },
            ]
          : [],
    },
  }));
}

const AMMO: Array<{
  id: string;
  name: L;
  short: string;
  caliber: string;
  penetrationPower: number;
  damage: number;
}> = [
  {
    id: 'fallback-ammo-545-pp',
    name: T('5.45x39mm PP', '5.45x39mm PP'),
    short: 'PP',
    caliber: '5.45x39mm',
    penetrationPower: 27,
    damage: 44,
  },
  {
    id: 'fallback-ammo-545-bt',
    name: T('5.45x39mm BT', '5.45x39mm BT'),
    short: 'BT',
    caliber: '5.45x39mm',
    penetrationPower: 37,
    damage: 42,
  },
  {
    id: 'fallback-ammo-556-m856a1',
    name: T('5.56x45mm M856A1', '5.56x45mm M856A1'),
    short: 'M856A1',
    caliber: '5.56x45mm',
    penetrationPower: 37,
    damage: 59,
  },
  {
    id: 'fallback-ammo-556-m855a1',
    name: T('5.56x45mm M855A1', '5.56x45mm M855A1'),
    short: 'M855A1',
    caliber: '5.56x45mm',
    penetrationPower: 44,
    damage: 49,
  },
  {
    id: 'fallback-ammo-762-bp',
    name: T('7.62x39mm BP', '7.62x39mm BP'),
    short: 'BP',
    caliber: '7.62x39mm',
    penetrationPower: 47,
    damage: 58,
  },
  {
    id: 'fallback-ammo-919-pbp',
    name: T('9x19mm PBP', '9x19mm PBP'),
    short: 'PBP',
    caliber: '9x19mm',
    penetrationPower: 28,
    damage: 52,
  },
  {
    id: 'fallback-ammo-338-ap',
    name: T('.338 LM AP', '.338 LM AP'),
    short: 'AP',
    caliber: '.338 Lapua Magnum',
    penetrationPower: 79,
    damage: 122,
  },
  {
    id: 'fallback-ammo-1270-flechette',
    name: T('12/70 フレシェット', '12/70 Flechette'),
    short: 'Flechette',
    caliber: '12/70',
    penetrationPower: 29,
    damage: 21,
  },
];

export function buildFallbackAmmo(lang: Lang): RawAmmo[] {
  return AMMO.map((ammo) => ({
    item: {
      id: ammo.id,
      name: ammo.name[lang],
      shortName: ammo.short,
    },
    caliber: ammo.caliber,
    penetrationPower: ammo.penetrationPower,
    damage: ammo.damage,
  }));
}

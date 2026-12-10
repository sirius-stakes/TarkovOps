import type { Lang } from './tarkov';

export const PROFILE_STORAGE_KEY = 'tarkov_ops_profile_v1';

export const TRADER_KEYS = [
  'prapor',
  'therapist',
  'skier',
  'peacekeeper',
  'mechanic',
  'ragman',
  'jaeger',
  'ref',
] as const;

export type TraderKey = (typeof TRADER_KEYS)[number];
export type TraderLevels = Record<TraderKey, number>;
export type TraderLevel = 1 | 2 | 3 | 4;

export interface UserProfile {
  version: 1;
  lang: Lang;
  traders: TraderLevels;
  fleaMarketUnlocked: boolean;
  completedTaskIds: string[];
  /** Reserved for phase 2 loadout persistence. */
  savedLoadouts: unknown[];
}

export interface TraderMeta {
  key: TraderKey;
  name: { ja: string; en: string };
  short: string;
}

export const TRADER_META: Record<TraderKey, TraderMeta> = {
  prapor: { key: 'prapor', name: { ja: 'プラポール', en: 'Prapor' }, short: 'PRP' },
  therapist: { key: 'therapist', name: { ja: 'セラピスト', en: 'Therapist' }, short: 'THR' },
  skier: { key: 'skier', name: { ja: 'スキア', en: 'Skier' }, short: 'SKR' },
  peacekeeper: { key: 'peacekeeper', name: { ja: 'ピースキーパー', en: 'Peacekeeper' }, short: 'PKP' },
  mechanic: { key: 'mechanic', name: { ja: 'メカニック', en: 'Mechanic' }, short: 'MEC' },
  ragman: { key: 'ragman', name: { ja: 'ラグマン', en: 'Ragman' }, short: 'RAG' },
  jaeger: { key: 'jaeger', name: { ja: 'イェーガー', en: 'Jaeger' }, short: 'JGR' },
  ref: { key: 'ref', name: { ja: 'レフ', en: 'Ref' }, short: 'REF' },
};

export function createDefaultTraders(): TraderLevels {
  return {
    prapor: 1,
    therapist: 1,
    skier: 1,
    peacekeeper: 1,
    mechanic: 1,
    ragman: 1,
    jaeger: 1,
    ref: 1,
  };
}

export function createDefaultProfile(): UserProfile {
  return {
    version: 1,
    lang: 'ja',
    traders: createDefaultTraders(),
    fleaMarketUnlocked: false,
    completedTaskIds: [],
    savedLoadouts: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toTraderLevel(value: unknown): TraderLevel {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const rounded = Math.round(value);
  if (rounded < 1) return 1;
  if (rounded > 4) return 4;
  return rounded as TraderLevel;
}

export type ProfileParseResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; error: string };

/**
 * Validates an imported profile (or a stored payload) and always returns a
 * fully populated profile. Unknown keys are ignored, values are clamped.
 */
export function parseUserProfile(input: unknown): ProfileParseResult {
  if (!isRecord(input)) {
    return { ok: false, error: 'Invalid JSON: profile must be an object.' };
  }

  const base = createDefaultProfile();
  const lang = input.lang === 'en' || input.lang === 'ja' ? input.lang : base.lang;

  const tradersInput = isRecord(input.traders) ? input.traders : {};
  const traders = createDefaultTraders();
  for (const key of TRADER_KEYS) {
    traders[key] = toTraderLevel(tradersInput[key]);
  }

  const completedTaskIds = Array.isArray(input.completedTaskIds)
    ? Array.from(
        new Set(
          input.completedTaskIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      ).slice(0, 20000)
    : [];

  const savedLoadouts = Array.isArray(input.savedLoadouts) ? input.savedLoadouts : [];

  return {
    ok: true,
    profile: {
      version: 1,
      lang,
      traders,
      fleaMarketUnlocked: input.fleaMarketUnlocked === true,
      completedTaskIds,
      savedLoadouts,
    },
  };
}

export function loadStoredProfile(): UserProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = parseUserProfile(JSON.parse(raw));
    return parsed.ok ? parsed.profile : createDefaultProfile();
  } catch {
    return createDefaultProfile();
  }
}

export function buildProfileExport(profile: UserProfile): string {
  return JSON.stringify(
    {
      app: 'TarkovOps',
      exportedAt: new Date().toISOString(),
      profile,
    },
    null,
    2,
  );
}

export function traderLevelSummary(traders: TraderLevels): string {
  return TRADER_KEYS.map((key) => traders[key]).join('·');
}

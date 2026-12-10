export type Lang = 'ja' | 'en';

/** ------------------------------------------------------------------
 * Raw tarkov.dev GraphQL payload types.
 * These types describe only fields requested by this app. Every field
 * is nullable because the API can change / omit values; normalization
 * always goes through type guards in `tarkovApi.ts`.
 * ------------------------------------------------------------------ */

export interface RawItemRef {
  id: string;
  name: string;
  shortName?: string | null;
  iconLink?: string | null;
  gridImageLink?: string | null;
  categories?: RawItemCategory[] | null;
}

export interface RawTrader {
  id: string;
  name: string;
  normalizedName: string;
}

export interface RawMap {
  id: string;
  name: string;
  normalizedName: string;
}

export interface RawTaskRequirement {
  task: { id: string; name: string } | null;
  /** tarkov.dev currently returns an array of statuses for this field. */
  status?: string | string[] | null;
}

export interface RawItemCategory {
  name: string;
}

export interface RawTaskObjective {
  id: string;
  type: string;
  description?: string | null;
  optional?: boolean | null;
  /** Deprecated upstream field, still populated; `items` is the modern shape. */
  item?: RawItemRef | null;
  items?: RawItemRef[] | null;
  count?: number | null;
  foundInRaid?: boolean | null;
}

export interface RawOfferUnlock {
  item?: (RawItemRef & { categories?: RawItemCategory[] | null }) | null;
  trader?: { name: string; normalizedName: string } | null;
  level?: number | null;
}

export interface RawTraderStandingReward {
  trader?: { name: string } | null;
  standing?: number | null;
}

export interface RawTaskRewards {
  offerUnlock?: RawOfferUnlock[] | null;
  traderStanding?: RawTraderStandingReward[] | null;
}

export interface RawTask {
  id: string;
  name: string;
  minPlayerLevel?: number | null;
  kappaRequired?: boolean | null;
  lightkeeperRequired?: boolean | null;
  trader?: RawTrader | null;
  map?: RawMap | null;
  taskRequirements?: RawTaskRequirement[] | null;
  objectives?: RawTaskObjective[] | null;
  finishRewards?: RawTaskRewards | null;
}

export interface RawAmmo {
  item?: RawItemRef | null;
  caliber?: string | null;
  penetrationPower?: number | null;
  damage?: number | null;
}

/** Normalized models used inside the app. */

export interface ItemRef {
  id: string;
  name: string;
  shortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
}

export interface TraderRef {
  id: string;
  name: string;
  normalizedName: string;
}

export interface ObjectiveModel {
  id: string;
  type: string;
  description: string;
  optional: boolean;
  item: ItemRef | null;
  count: number | null;
  foundInRaid: boolean;
}

export interface UnlockModel {
  itemId: string;
  itemName: string;
  shortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
  traderName: string;
  traderNormalized: string;
  level: number;
}

export interface TaskRequirementLink {
  taskId: string;
  taskName: string;
  status: string | null;
}

export interface TaskNode {
  id: string;
  name: string;
  minPlayerLevel: number;
  kappaRequired: boolean;
  lightkeeperRequired: boolean;
  trader: TraderRef | null;
  map: { id: string; name: string; normalizedName: string } | null;
  requirements: TaskRequirementLink[];
  objectives: ObjectiveModel[];
  unlocks: UnlockModel[];
  traderStanding: { traderName: string; standing: number }[];
}

export interface AmmoModel {
  id: string;
  name: string;
  shortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
  caliber: string;
  penetrationPower: number | null;
  damage: number | null;
}

export type DataSource = 'network' | 'cache' | 'static' | 'fallback';

/** Task status shared by both the prerequisite and follow-up columns. */
export type TaskStatus = 'completed' | 'ready' | 'locked';

export interface TaskDataset {
  tasks: TaskNode[];
  ammo: AmmoModel[];
  source: DataSource;
  fetchedAt: number;
  lang: Lang;
  warnings: string[];
}

/** Cache record persisted for 24h per language. */
export interface CachedDataset {
  version: 2;
  lang: Lang;
  fetchedAt: number;
  tasks: TaskNode[];
  ammo: AmmoModel[];
}

export interface DataLoadResult {
  dataset: TaskDataset;
  cacheState: 'fresh' | 'stale' | 'static' | 'missing' | 'bypassed';
  error: string | null;
}

/** Flat arrays written by `npm run fetch-data` into `public/data/`. */
export interface StaticTaskPayload {
  version: number;
  lang: Lang;
  generatedAt: number;
  source: string;
  tasks: RawTask[];
}

export interface StaticAmmoPayload {
  version: number;
  lang: Lang;
  generatedAt: number;
  source: string;
  ammo: RawAmmo[];
}

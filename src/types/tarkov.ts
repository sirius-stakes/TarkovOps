export type Lang = 'ja' | 'en';

export type ThemeMode = 'dark' | 'light';

/** ------------------------------------------------------------------
 * Raw json.tarkov.dev / legacy fallback payload types.
 *
 * `json.tarkov.dev` exposes IDs and translation keys; the fetch script
 * resolves them into the hybrid shape below. The same guards in
 * `tarkovApi.ts` still accept the older embedded-item shape used by the
 * bundled fallback so both paths can coexist.
 * ------------------------------------------------------------------ */

export interface RawItemRef {
  id: string;
  name: string;
  shortName?: string | null;
  /** Localized alias kept for search; the displayed name stays the source name. */
  localizedName?: string | null;
  localizedShortName?: string | null;
  iconLink?: string | null;
  gridImageLink?: string | null;
  categories?: RawItemCategory[] | string[] | null;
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
  /** json.tarkov.dev returns an array of statuses for this field. */
  status?: string | string[] | null;
}

export interface RawItemCategory {
  name: string;
}

export interface RawObjectiveZone {
  id?: string | null;
  map?: RawMap | string | null;
}

export interface RawPossibleLocation {
  map?: RawMap | string | null;
  positions?: unknown[] | null;
}

export interface RawTaskObjective {
  id: string;
  type: string;
  description?: string | null;
  optional?: boolean | null;
  /** Deprecated embedded-object field kept for fallback compatibility. */
  item?: RawItemRef | string | null;
  /** Alternative embedded items (legacy shape). */
  items?: RawItemRef[] | string[] | null;
  /** Slim static shape: item IDs resolved against the dataset item index. */
  itemIds?: string[] | null;
  /** Keys required to reach the objective item (static shape). */
  requiredKeyIds?: string[] | null;
  /** Raw key lists from json.tarkov.dev (`requiredKeys` can be nested). */
  requiredKeys?: unknown[] | null;
  questItem?: RawItemRef | string | null;
  markerItem?: RawItemRef | string | null;
  containsAll?: RawItemRef[] | string[] | null;
  usingWeapon?: unknown[] | null;
  usingWeaponMods?: unknown[] | null;
  wearing?: unknown[] | null;
  notWearing?: unknown[] | null;
  /** Maps where this objective takes place (raw ids or resolved refs). */
  maps?: Array<RawMap | string> | null;
  zones?: RawObjectiveZone[] | null;
  possibleLocations?: RawPossibleLocation[] | null;
  count?: number | null;
  foundInRaid?: boolean | null;
}

export interface RawOfferUnlock {
  item?: (RawItemRef & { categories?: RawItemCategory[] | null }) | null;
  itemId?: string | null;
  trader?: { id?: string | null; name: string; normalizedName?: string | null } | null;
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
  /** Slim static shape: unlock rewards are stored separately. */
  unlocks?: RawOfferUnlock[] | null;
  traderStanding?: RawTraderStandingReward[] | null;
}

export interface RawAmmo {
  item?: RawItemRef | null;
  caliber?: string | null;
  penetrationPower?: number | null;
  damage?: number | null;
}

export interface RawItem {
  id: string;
  name: string;
  shortName?: string | null;
  localizedName?: string | null;
  localizedShortName?: string | null;
  iconLink?: string | null;
  gridImageLink?: string | null;
  types?: string[] | null;
  cashOffers?: RawItemOffer[] | null;
}

export interface RawItemOffer {
  traderId?: string | null;
  traderName?: string | null;
  traderNormalized?: string | null;
  price?: number | null;
  currency?: string | null;
  minTraderLevel?: number | null;
}

export interface RawBarterRequirement {
  itemId: string;
  count: number;
}

export interface RawBarter {
  id: string;
  traderId?: string | null;
  traderName?: string | null;
  traderNormalized?: string | null;
  level?: number | null;
  requiredItems?: RawBarterRequirement[] | null;
  offeredItemId?: string | null;
  offeredCount?: number | null;
}

/** Normalized models used inside the app. */

export interface ItemRef {
  id: string;
  /** Source name shown in the UI (English / upstream original). */
  name: string;
  shortName: string;
  /** Localized alias used only for search. */
  localizedName: string;
  localizedShortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
}

export interface ItemCashOffer {
  traderId: string;
  traderName: string;
  traderNormalized: string;
  price: number | null;
  currency: string;
  minTraderLevel: number;
}

export interface ItemModel extends ItemRef {
  types: string[];
  cashOffers: ItemCashOffer[];
}

export interface BarterRequirement {
  itemId: string;
  count: number;
}

export interface BarterOfferModel {
  id: string;
  traderId: string;
  traderName: string;
  traderNormalized: string;
  level: number;
  requiredItems: BarterRequirement[];
  offeredItemId: string;
  offeredCount: number;
}

export interface TraderRef {
  id: string;
  name: string;
  normalizedName: string;
}

export interface MapRef {
  id: string;
  name: string;
  normalizedName: string;
}

export interface ObjectiveZoneModel {
  id: string;
  map: MapRef | null;
}

export interface ObjectiveVisitPoint {
  map: MapRef | null;
  positionCount: number;
}

export interface ObjectiveModel {
  id: string;
  type: string;
  description: string;
  optional: boolean;
  /** Primary item (first alternative) kept for existing callers. */
  item: ItemRef | null;
  /** Every alternative accepted by the objective, when known. */
  items: ItemRef[];
  /** Keys needed to open or reach the objective item. */
  requiredKeys: ItemRef[];
  /** Maps referenced by the objective (zones / possible locations). */
  maps: MapRef[];
  /** Named mission zones, e.g. dorms second floor. */
  zones: ObjectiveZoneModel[];
  /** Loose item spawn points (coordinates stay out of the UI for now). */
  possibleLocations: ObjectiveVisitPoint[];
  count: number | null;
  foundInRaid: boolean;
}

export interface UnlockModel {
  itemId: string;
  itemName: string;
  shortName: string;
  localizedName: string;
  localizedShortName: string;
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
  map: MapRef | null;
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
  items: ItemModel[];
  barters: BarterOfferModel[];
  source: DataSource;
  fetchedAt: number;
  lang: Lang;
  warnings: string[];
}

/** Cache record persisted for 24h per language. */
export interface CachedDataset {
  version: 4;
  lang: Lang;
  fetchedAt: number;
  tasks: TaskNode[];
  ammo: AmmoModel[];
  items: ItemModel[];
  barters: BarterOfferModel[];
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

export interface StaticItemPayload {
  version: number;
  lang: Lang;
  generatedAt: number;
  source: string;
  items: RawItem[];
}

export interface StaticBarterPayload {
  version: number;
  lang: Lang;
  generatedAt: number;
  source: string;
  barters: RawBarter[];
}

export interface StaticAmmoPayload {
  version: number;
  lang: Lang;
  generatedAt: number;
  source: string;
  ammo: RawAmmo[];
}

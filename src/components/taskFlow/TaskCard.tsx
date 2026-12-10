import { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Coins,
  HelpCircle,
  Info,
  Lock,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Star,
  Target,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  BarterOfferModel,
  ItemModel,
  Lang,
  MapRef,
  TaskNode,
  TaskStatus,
} from '../../types/tarkov';
import { matchPriorityItem } from '../../data/priorityItems';
import { classNames, text } from '../../utils/format';
import { ItemIcon } from '../common/ItemIcon';
import { TaskNotesPanel } from './TaskNotesPanel';

interface TaskCardProps {
  task: TaskNode;
  lang: Lang;
  status: TaskStatus;
  favorite: boolean;
  favoriteItemSet: ReadonlySet<string>;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  onToggle: () => void;
  onToggleFavorite: () => void;
  onToggleFavoriteItem: (itemId: string) => void;
}

const STATUS_META: Record<
  TaskStatus,
  { bar: string; badge: string; icon: LucideIcon; ja: string; en: string }
> = {
  completed: {
    bar: 'bg-ok',
    badge: 'status-completed',
    icon: CheckCircle2,
    ja: '完了',
    en: 'COMPLETED',
  },
  ready: {
    bar: 'bg-amber',
    badge: 'status-ready',
    icon: Circle,
    ja: '受注可能',
    en: 'READY',
  },
  locked: {
    bar: 'bg-locked',
    badge: 'status-locked',
    icon: Lock,
    ja: 'ロック中',
    en: 'LOCKED',
  },
};

function formatPrice(value: number, lang: Lang): string {
  return value.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US');
}

interface Acquisition {
  kind: 'cash' | 'barter' | 'unknown';
  summary: string;
}

/**
 * Resolves how an unlock reward is acquired. Cash offers win over barters, and
 * an unknown result is reported explicitly rather than guessed.
 */
function describeAcquisition(
  itemId: string,
  itemsById: ReadonlyMap<string, ItemModel>,
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>,
  lang: Lang,
): Acquisition {
  const item = itemsById.get(itemId);
  const offers = item?.cashOffers ?? [];
  if (offers.length > 0) {
    const best = offers.reduce((current, candidate) => {
      const currentPrice = current.price ?? Number.POSITIVE_INFINITY;
      const candidatePrice = candidate.price ?? Number.POSITIVE_INFINITY;
      return candidatePrice < currentPrice ? candidate : current;
    });
    const price =
      best.price === null
        ? text(lang, '価格不明', 'PRICE UNKNOWN')
        : `${formatPrice(best.price, lang)} ${best.currency}`;
    return { kind: 'cash', summary: `${best.traderName} · ${price}` };
  }

  const barters = (bartersByOfferedId.get(itemId) ?? [])
    .slice()
    .sort((a, b) => a.level - b.level);
  if (barters.length > 0) {
    const best = barters[0];
    const parts = best.requiredItems.map((requirement) => {
      const required = itemsById.get(requirement.itemId);
      const name = required?.shortName ?? required?.name ?? requirement.itemId;
      return `${name} ×${requirement.count}`;
    });
    const more = barters.length > 1 ? ` +${barters.length - 1}` : '';
    return { kind: 'barter', summary: `${best.traderName} · ${parts.join(' / ')}${more}` };
  }

  return {
    kind: 'unknown',
    summary: text(
      lang,
      '交換条件はゲーム内/データ要確認',
      'CHECK IN-GAME / DATA PENDING',
    ),
  };
}

interface VisitLocation {
  map: MapRef;
  labels: string[];
  objectiveCount: number;
}

function collectVisitLocations(task: TaskNode): VisitLocation[] {
  const byMapId = new Map<string, VisitLocation>();
  const add = (map: MapRef | null, label?: string) => {
    if (!map) return;
    let entry = byMapId.get(map.id);
    if (!entry) {
      entry = { map, labels: [], objectiveCount: 0 };
      byMapId.set(map.id, entry);
    }
    entry.objectiveCount += 1;
    if (label && !entry.labels.includes(label)) entry.labels.push(label);
  };

  if (task.map) add(task.map);
  for (const objective of task.objectives) {
    for (const map of objective.maps) add(map);
    for (const zone of objective.zones) add(zone.map, zone.id);
    for (const location of objective.possibleLocations) {
      add(location.map);
    }
  }

  return Array.from(byMapId.values()).sort((a, b) => a.map.name.localeCompare(b.map.name));
}

function FavoriteItemButton({
  active,
  lang,
  onClick,
  className,
}: {
  active: boolean;
  lang: Lang;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={
        active
          ? text(lang, 'お気に入りから外す', 'Remove from favorites')
          : text(lang, 'お気に入りに追加', 'Add to favorites')
      }
      title={active ? text(lang, 'お気に入り解除', 'Unfavorite') : text(lang, 'お気に入り', 'Favorite')}
      className={classNames(
        'flex shrink-0 items-center justify-center border transition-colors',
        active
          ? 'border-amber/40 text-amber hover:bg-amber/10'
          : 'border-line/70 text-muted/50 hover:border-amber/40 hover:text-amber',
        className,
      )}
    >
      <Star className={classNames('h-3 w-3', active && 'fill-amber')} />
    </button>
  );
}

export function TaskCard({
  task,
  lang,
  status,
  favorite,
  favoriteItemSet,
  itemsById,
  bartersByOfferedId,
  onToggle,
  onToggleFavorite,
  onToggleFavoriteItem,
}: TaskCardProps) {
  const meta = STATUS_META[status];
  const StatusIcon = meta.icon;
  const completed = status === 'completed';
  const [previewMapId, setPreviewMapId] = useState<string | null>(null);
  const visitLocations = collectVisitLocations(task);

  return (
    <article
      className={classNames(
        'panel overflow-hidden',
        status === 'completed'
          ? 'border-ok/35'
          : status === 'ready'
            ? 'border-amber/35'
            : 'border-line',
      )}
    >
      <div className={classNames('h-0.5 w-full', meta.bar)} />
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest2 text-muted">
              <Target className="h-3 w-3 text-amber" />
              {text(lang, '選択中のタスク', 'ACTIVE NODE')}
              <span className="text-muted/40">/</span>
              <span className="truncate text-muted/60">{task.id}</span>
            </div>
            <h2 className="mt-1.5 text-balance font-display text-xl font-semibold leading-tight tracking-wide sm:text-2xl">
              {task.name}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <FavoriteItemButton
              active={favorite}
              lang={lang}
              onClick={onToggleFavorite}
              className="h-8 w-8"
            />
            <span
              className={classNames(
                'inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[10px] uppercase tracking-wider',
                meta.badge,
              )}
            >
              <StatusIcon className="h-3 w-3" />
              {text(lang, meta.ja, meta.en)}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {task.trader && (
            <span className="chip border-info/35 text-ink/80">
              <UserRound className="h-2.5 w-2.5" />
              {task.trader.name}
            </span>
          )}
          {task.map && (
            <span className="chip">
              <MapPin className="h-2.5 w-2.5" />
              {task.map.name}
            </span>
          )}
          <span className="chip">
            LVL <span className="text-ink">{task.minPlayerLevel}</span>
          </span>
          {task.kappaRequired && (
            <span className="chip border-amber/50 text-amber-soft">
              <Star className="h-2.5 w-2.5" />
              KAPPA
            </span>
          )}
          {task.lightkeeperRequired && (
            <span className="chip border-danger/40 text-danger">
              <ShieldAlert className="h-2.5 w-2.5" />
              LIGHTKEEPER
            </span>
          )}
        </div>

        <div className="mt-4">
          <div className="divider-label mb-2">
            {text(lang, '達成条件', 'OBJECTIVES')}{' '}
            <span className="text-muted/50">{task.objectives.length}</span>
          </div>
          {task.objectives.length === 0 ? (
            <p className="border border-dashed border-line px-3 py-3 text-xs text-muted">
              {text(lang, 'このタスクの達成条件データはありません。', 'No objective data is available for this task.')}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {task.objectives.map((objective, index) => {
                const item = objective.item;
                const label = objective.description || item?.name || '—';
                const favoriteItem = item ? favoriteItemSet.has(item.id) : false;
                return (
                  <li
                    key={objective.id}
                    className="flex items-start gap-2.5 border border-line/70 bg-panel2/35 px-2.5 py-2"
                  >
                    {item ? (
                      <ItemIcon
                        itemId={item.id}
                        iconLink={item.iconLink}
                        gridImageLink={item.gridImageLink}
                        name={item.name}
                        categories={item.categories}
                        size="sm"
                      />
                    ) : (
                      <span className="item-slot h-9 w-9 font-mono text-[9px] text-muted/60">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1.5 text-xs leading-relaxed text-ink/90">
                        <span>{label}</span>
                      </div>
                      {item && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="chip border-amber/25 bg-amber/5 text-amber-soft">
                            {item.shortName}
                          </span>
                          {objective.count !== null && (
                            <span className="font-mono text-[10px] text-muted">
                              × {objective.count.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US')}
                            </span>
                          )}
                          {objective.foundInRaid && (
                            <span className="chip border-danger/40 bg-danger/10 text-danger">FiR</span>
                          )}
                          {objective.optional && (
                            <span className="chip text-muted/70">{text(lang, '任意', 'OPTIONAL')}</span>
                          )}
                          <FavoriteItemButton
                            active={favoriteItem}
                            lang={lang}
                            onClick={() => onToggleFavoriteItem(item.id)}
                            className="ml-auto h-6 w-6"
                          />
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[9px] text-muted/40">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {visitLocations.length > 0 && (
          <div className="mt-4">
            <div className="divider-label mb-2">
              {text(lang, '対象マップ・訪問場所', 'TARGET MAPS & VISIT POINTS')}{' '}
              <span className="text-muted/50">{visitLocations.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visitLocations.map((location) => {
                const isSelected = previewMapId === location.map.id;
                return (
                  <button
                    key={location.map.id}
                    type="button"
                    onClick={() => setPreviewMapId(location.map.id)}
                    className={classNames(
                      'chip inline-flex items-center gap-1.5 transition-colors',
                      isSelected
                        ? 'border-amber/60 bg-amber/10 text-amber-soft'
                        : 'border-info/35 text-ink/80 hover:border-amber/50 hover:text-amber-soft',
                    )}
                    title={text(
                      lang,
                      `${location.map.name}：スポーン情報連携は未実装`,
                      `${location.map.name}: spawn intel integration not deployed`,
                    )}
                  >
                    <MapPin className="h-2.5 w-2.5" />
                    <span>{location.map.name}</span>
                    {location.labels.length > 0 && (
                      <span className="text-muted/60">
                        ({location.labels.slice(0, 2).join(', ')})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {previewMapId && (
              <div className="mt-2 flex items-start gap-2 border border-line bg-panel2/40 px-2.5 py-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
                  <span className="text-ink/80">
                    {visitLocations.find((loc) => loc.map.id === previewMapId)?.map.name ??
                      previewMapId}
                  </span>
                  {text(
                    lang,
                    ' のスポーン・敵動線・警戒エリア表示はフェーズ [03] で実装予定です。マップIDを保持した選択導線として用意されています。',
                    ' spawn points, threat lanes and alert zones are planned for phase [03]. This button keeps the map ID for future integration.',
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMapId(null)}
                  aria-label={text(lang, '閉じる', 'Close')}
                  className="shrink-0 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-4">
          <div className="divider-label mb-2">
            {text(lang, '解放報酬', 'UNLOCK REWARDS')}{' '}
            <span className="text-muted/50">{task.unlocks.length}</span>
          </div>
          {task.unlocks.length === 0 ? (
            <p className="border border-dashed border-line px-3 py-3 text-xs text-muted">
              {text(lang, '購入解放報酬はありません。', 'No purchase unlocks recorded.')}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {task.unlocks.map((unlock) => {
                const priority = matchPriorityItem(unlock.itemName);
                const acquisition = describeAcquisition(
                  unlock.itemId,
                  itemsById,
                  bartersByOfferedId,
                  lang,
                );
                const favoriteItem = favoriteItemSet.has(unlock.itemId);
                const AcquisitionIcon =
                  acquisition.kind === 'cash'
                    ? Coins
                    : acquisition.kind === 'barter'
                      ? ArrowLeftRight
                      : HelpCircle;
                return (
                  <li
                    key={`${unlock.itemId}-${unlock.traderNormalized}-${unlock.level}`}
                    className={classNames(
                      'flex items-start gap-2.5 border px-2.5 py-2',
                      priority
                        ? 'border-amber/40 bg-amber/5'
                        : 'border-line/70 bg-panel2/35',
                    )}
                  >
                    <ItemIcon
                      itemId={unlock.itemId}
                      iconLink={unlock.iconLink}
                      gridImageLink={unlock.gridImageLink}
                      name={unlock.itemName}
                      categories={unlock.categories}
                      size="sm"
                      wide
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        {priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
                        <span className="truncate">{unlock.itemName}</span>
                        {priority && (
                          <span className="chip border-amber/40 text-amber-soft">PRIORITY</span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted">
                        {unlock.traderName} · LL{unlock.level}
                        {unlock.categories.length > 0 && ` · ${unlock.categories.join(' / ')}`}
                      </div>
                      <div
                        className={classNames(
                          'mt-1 flex items-start gap-1 text-[10px] leading-relaxed',
                          acquisition.kind === 'unknown' ? 'text-muted/70' : 'text-ink/75',
                        )}
                      >
                        <AcquisitionIcon className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="break-words">
                          <span className="font-mono uppercase tracking-wide text-muted/70">
                            {acquisition.kind === 'cash'
                              ? text(lang, '現金購入', 'CASH')
                              : acquisition.kind === 'barter'
                                ? text(lang, '物々交換', 'BARTER')
                                : text(lang, '要確認', 'UNKNOWN')}
                          </span>
                          {' · '}
                          {acquisition.summary}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <FavoriteItemButton
                        active={favoriteItem}
                        lang={lang}
                        onClick={() => onToggleFavoriteItem(unlock.itemId)}
                        className="h-6 w-6"
                      />
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted/50" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {task.traderStanding.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {task.traderStanding.map((standing) => (
              <span key={standing.traderName} className="chip border-ok/30 text-ok">
                {standing.traderName} +{standing.standing.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        <TaskNotesPanel task={task} lang={lang} />

        <div className="mt-4 border-t border-line pt-3">
          <button
            type="button"
            onClick={onToggle}
            className={classNames(
              'btn w-full',
              completed ? 'btn-ok' : status === 'ready' ? 'btn-amber' : 'btn-locked',
            )}
          >
            {completed ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                {text(lang, '完了を取り消す', 'MARK AS INCOMPLETE')}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {text(lang, '完了済みにする', 'MARK AS COMPLETED')}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

interface TaskListRowProps {
  task: TaskNode;
  lang: Lang;
  status: TaskStatus;
  priority?: boolean;
  favorite?: boolean;
  onSelect: () => void;
}

const ROW_STATUS_META: Record<
  TaskStatus,
  { border: string; icon: LucideIcon; iconClass: string; labelJa: string; labelEn: string }
> = {
  completed: {
    border: 'border-ok/35 bg-ok/[0.06] hover:border-ok/60',
    icon: CheckCircle2,
    iconClass: 'border-ok/60 text-ok',
    labelJa: '完了',
    labelEn: 'DONE',
  },
  ready: {
    border: 'border-amber/40 bg-amber/[0.06] hover:border-amber/70',
    icon: Circle,
    iconClass: 'border-amber/60 text-amber',
    labelJa: '受注可能',
    labelEn: 'READY',
  },
  locked: {
    border: 'border-locked/40 bg-locked/[0.06] hover:border-locked/70',
    icon: Lock,
    iconClass: 'border-locked/60 text-muted/70',
    labelJa: 'ロック',
    labelEn: 'LOCKED',
  },
};

export function TaskListRow({ task, lang, status, priority, favorite, onSelect }: TaskListRowProps) {
  const meta = ROW_STATUS_META[status];
  const StatusIcon = meta.icon;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={classNames(
        'group flex w-full items-center gap-2.5 border px-2.5 py-2 text-left transition-colors',
        meta.border,
      )}
      aria-label={`${task.name} (${text(lang, meta.labelJa, meta.labelEn)})`}
    >
      <span
        className={classNames(
          'flex h-5 w-5 shrink-0 items-center justify-center border',
          meta.iconClass,
        )}
      >
        <StatusIcon className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium text-ink">{task.name}</span>
          {favorite && <Star className="h-2.5 w-2.5 shrink-0 fill-amber text-amber" />}
          {priority && <Star className="h-2.5 w-2.5 shrink-0 text-amber" />}
        </span>
        <span className="mt-0.5 flex items-center gap-1 truncate font-mono text-[9px] uppercase tracking-wide text-muted/70">
          {task.trader?.name ?? '—'}
          <span className="text-muted/30">/</span>
          {task.map?.name ?? text(lang, '全マップ', 'ANY MAP')}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-mono text-[9px] text-muted/60">L{task.minPlayerLevel}</span>
        <span className="mt-0.5 block font-mono text-[8px] uppercase tracking-wider text-muted/45">
          {text(lang, meta.labelJa, meta.labelEn)}
        </span>
      </span>
    </button>
  );
}

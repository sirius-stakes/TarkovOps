import { useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Circle,
  Coins,
  ExternalLink,
  HelpCircle,
  Info,
  ListChecks,
  Lock,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Star,
  Unlock,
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
    en: 'Completed',
  },
  ready: {
    bar: 'bg-amber',
    badge: 'status-ready',
    icon: Circle,
    ja: '受注可能',
    en: 'Ready',
  },
  locked: {
    bar: 'bg-locked',
    badge: 'status-locked',
    icon: Lock,
    ja: 'ロック中',
    en: 'Locked',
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
        ? text(lang, '価格不明', 'Price unknown')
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
    summary: text(lang, '交換条件はゲーム内またはデータで要確認', 'Check in-game or data pending'),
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
        'flex shrink-0 items-center justify-center rounded-md border transition-colors',
        active
          ? 'border-amber/40 bg-amber/10 text-amber hover:bg-amber/15'
          : 'border-line text-muted hover:border-amber/40 hover:text-amber',
        className,
      )}
    >
      <Star className={classNames('h-3.5 w-3.5', active && 'fill-amber')} />
    </button>
  );
}

function SectionHeading({
  icon: Icon,
  iconClass,
  title,
  count,
}: {
  icon: LucideIcon;
  iconClass?: string;
  title: string;
  count?: string;
}) {
  return (
    <div className="mb-2.5 flex items-center gap-2">
      <Icon className={classNames('h-4 w-4', iconClass ?? 'text-amber')} />
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      {count !== undefined && (
        <span className="ml-auto text-xs text-muted">{count}</span>
      )}
    </div>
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
    <article className="panel-active overflow-hidden">
      <div className={classNames('h-1 w-full', meta.bar)} aria-hidden="true" />
      <header className="border-b border-line px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {task.trader && (
                <span className="chip border-info/35 text-ink/85">
                  <UserRound className="h-3 w-3" />
                  {task.trader.name}
                </span>
              )}
              {task.map && (
                <span className="chip">
                  <MapPin className="h-3 w-3" />
                  {task.map.name}
                </span>
              )}
              <span className="chip">
                {text(lang, 'Lv.', 'Lv.')}
                <span className="text-ink">{task.minPlayerLevel}</span>
              </span>
              {task.kappaRequired && (
                <span className="chip border-amber/50 text-amber-soft">
                  <Star className="h-3 w-3" />
                  KAPPA
                </span>
              )}
              {task.lightkeeperRequired && (
                <span className="chip border-danger/40 text-danger">
                  <ShieldAlert className="h-3 w-3" />
                  LIGHTKEEPER
                </span>
              )}
            </div>
            <h2 className="mt-2.5 text-balance font-display text-xl font-semibold leading-snug tracking-wide sm:text-2xl">
              {task.name}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <FavoriteItemButton
              active={favorite}
              lang={lang}
              onClick={onToggleFavorite}
              className="h-9 w-9"
            />
            <span
              className={classNames(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium',
                meta.badge,
              )}
            >
              <StatusIcon className="h-3.5 w-3.5" />
              {text(lang, meta.ja, meta.en)}
            </span>
          </div>
        </div>
      </header>

      <div className="space-y-5 px-4 py-4 sm:px-5">
        <section>
          <SectionHeading
            icon={ListChecks}
            title={text(lang, '達成条件', 'Objectives')}
            count={`${task.objectives.length}${text(lang, '件', '')}`}
          />
          {task.objectives.length === 0 ? (
            <p className="rounded-md border border-dashed border-line px-3 py-3 text-xs text-muted">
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
                    className="flex items-start gap-3 rounded-md border border-line/70 bg-panel2/35 px-3 py-2.5"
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
                      <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line text-xs text-muted">
                        {index + 1}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] leading-relaxed text-ink">{label}</div>
                      {item && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-medium text-amber-soft">{item.shortName}</span>
                          {objective.count !== null && (
                            <span className="text-xs text-muted">
                              × {objective.count.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US')}
                            </span>
                          )}
                          {objective.foundInRaid && (
                            <span className="rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger">
                              FiR
                            </span>
                          )}
                          {objective.optional && (
                            <span className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">
                              {text(lang, '任意', 'Optional')}
                            </span>
                          )}
                          <FavoriteItemButton
                            active={favoriteItem}
                            lang={lang}
                            onClick={() => onToggleFavoriteItem(item.id)}
                            className="ml-auto h-7 w-7"
                          />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {visitLocations.length > 0 && (
          <section>
            <SectionHeading
              icon={MapPin}
              iconClass="text-info"
              title={text(lang, '対象マップ・訪問場所', 'Target maps & locations')}
              count={`${visitLocations.length}${text(lang, '件', '')}`}
            />
            <div className="flex flex-wrap gap-1.5">
              {visitLocations.map((location) => {
                const isSelected = previewMapId === location.map.id;
                return (
                  <button
                    key={location.map.id}
                    type="button"
                    onClick={() => setPreviewMapId(location.map.id)}
                    className={classNames(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                      isSelected
                        ? 'border-amber/60 bg-amber/10 text-amber-soft'
                        : 'border-line bg-panel2/40 text-ink/85 hover:border-amber/40 hover:text-amber-soft',
                    )}
                    title={text(
                      lang,
                      `${location.map.name}：スポーン情報連携は準備中`,
                      `${location.map.name}: spawn intel integration is planned`,
                    )}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{location.map.name}</span>
                    {location.labels.length > 0 && (
                      <span className="text-muted">
                        ({location.labels.slice(0, 2).join(', ')})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex justify-end">
              <a
                href={`https://wikiwiki.jp/eft/?cmd=search&word=${encodeURIComponent(task.name)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel2/40 px-2.5 py-1.5 text-xs font-medium text-ink/85 transition-colors hover:border-amber/40 hover:text-amber-soft"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {text(lang, '日本語Wikiで場所を見る', 'View locations on EFT Wiki (JP)')}
              </a>
            </div>
            {previewMapId && (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-line bg-panel2/40 px-3 py-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                <div className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
                  <span className="font-medium text-ink">
                    {visitLocations.find((loc) => loc.map.id === previewMapId)?.map.name ??
                      previewMapId}
                  </span>
                  {text(
                    lang,
                    ' のスポーン・敵動線・警戒エリア表示は今後のアップデートで追加予定です。',
                    ' spawn points, threat lanes and alert zones are planned for a future update.',
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMapId(null)}
                  aria-label={text(lang, '閉じる', 'Close')}
                  className="shrink-0 text-muted transition-colors hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>
        )}

        <section>
          <SectionHeading
            icon={Unlock}
            iconClass="text-ok"
            title={text(lang, '解放報酬', 'Unlock rewards')}
            count={`${task.unlocks.length}${text(lang, '件', '')}`}
          />
          {task.unlocks.length === 0 ? (
            <p className="rounded-md border border-dashed border-line px-3 py-3 text-xs text-muted">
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
                      'flex items-start gap-3 rounded-md border px-3 py-2.5',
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
                      <div className="flex items-center gap-1.5">
                        {priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
                        <span className="truncate text-[13px] font-medium text-ink">
                          {unlock.itemName}
                        </span>
                        {priority && (
                          <span className="shrink-0 rounded border border-amber/40 px-1.5 py-0.5 text-xs font-medium text-amber-soft">
                            {text(lang, '優先', 'Priority')}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        {unlock.traderName} · LL{unlock.level}
                        {unlock.categories.length > 0 && ` · ${unlock.categories.join(' / ')}`}
                      </div>
                      <div
                        className={classNames(
                          'mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed',
                          acquisition.kind === 'unknown' ? 'text-muted' : 'text-ink/80',
                        )}
                      >
                        <AcquisitionIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                        <span className="break-words">
                          <span className="font-medium text-ink/90">
                            {acquisition.kind === 'cash'
                              ? text(lang, '現金購入', 'Cash')
                              : acquisition.kind === 'barter'
                                ? text(lang, '物々交換', 'Barter')
                                : text(lang, '要確認', 'Unknown')}
                          </span>
                          <span className="text-muted"> · </span>
                          {acquisition.summary}
                        </span>
                      </div>
                    </div>
                    <FavoriteItemButton
                      active={favoriteItem}
                      lang={lang}
                      onClick={() => onToggleFavoriteItem(unlock.itemId)}
                      className="h-7 w-7"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {task.traderStanding.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {task.traderStanding.map((standing) => (
              <span
                key={standing.traderName}
                className="inline-flex items-center rounded-md border border-ok/30 bg-ok/[0.06] px-2 py-0.5 text-xs text-ok"
              >
                {standing.traderName} +{standing.standing.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        <TaskNotesPanel task={task} lang={lang} />

        <div className="border-t border-line pt-4">
          <button
            type="button"
            onClick={onToggle}
            className={classNames(
              'btn w-full py-2.5',
              completed ? 'btn-ok' : status === 'ready' ? 'btn-amber' : 'btn-locked',
            )}
          >
            {completed ? (
              <>
                <RotateCcw className="h-4 w-4" />
                {text(lang, '未完了に戻す', 'Mark as incomplete')}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {text(lang, '完了にする', 'Mark as completed')}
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
  active?: boolean;
  onSelect: () => void;
}

const ROW_STATUS_META: Record<
  TaskStatus,
  { border: string; icon: LucideIcon; iconClass: string; labelJa: string; labelEn: string }
> = {
  completed: {
    border: 'border-ok/25 bg-ok/[0.05] hover:border-ok/45',
    icon: CheckCircle2,
    iconClass: 'border-ok/50 text-ok',
    labelJa: '完了',
    labelEn: 'Completed',
  },
  ready: {
    border: 'border-amber/30 bg-amber/[0.05] hover:border-amber/50',
    icon: Circle,
    iconClass: 'border-amber/50 text-amber',
    labelJa: '受注可能',
    labelEn: 'Ready',
  },
  locked: {
    border: 'border-line bg-panel2/30 hover:border-locked/70 hover:bg-panel2/60',
    icon: Lock,
    iconClass: 'border-locked/60 text-muted',
    labelJa: 'ロック中',
    labelEn: 'Locked',
  },
};

export function TaskListRow({
  task,
  lang,
  status,
  priority,
  favorite,
  active = false,
  onSelect,
}: TaskListRowProps) {
  const meta = ROW_STATUS_META[status];
  const StatusIcon = meta.icon;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={classNames(
        'group flex w-full items-start gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors',
        active ? 'border-amber/60 bg-amber/10' : meta.border,
      )}
      aria-label={`${task.name} (${text(lang, meta.labelJa, meta.labelEn)})`}
    >
      <span
        className={classNames(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border',
          meta.iconClass,
        )}
      >
        <StatusIcon className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">
            {task.name}
          </span>
          {favorite && <Star className="h-3 w-3 shrink-0 fill-amber text-amber" />}
          {priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
        </span>
        <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
          {task.trader?.name ?? '—'}
          <span aria-hidden="true">·</span>
          {task.map?.name ?? text(lang, '全マップ', 'Any map')}
        </span>
      </span>
      <span className="shrink-0 pt-0.5 text-xs text-muted">
        Lv.{task.minPlayerLevel}
      </span>
    </button>
  );
}

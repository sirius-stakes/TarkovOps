import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Circle,
  Coins,
  Crosshair,
  Flag,
  GitBranch,
  Home,
  Lock,
  MapPin,
  Minus,
  Package,
  Plus,
  Route,
  Search,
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
  TaskNode,
  TaskStatus,
} from '../../types/tarkov';
import {
  computeDependencyDepths,
  getTaskStatus,
  type TaskGraph,
} from '../../services/taskGraphService';
import { matchPriorityItem } from '../../data/priorityItems';
import { classNames, text } from '../../utils/format';
import type { TaskFilter } from './TaskSearchBar';

interface TaskRoadmapViewProps {
  graph: TaskGraph;
  target: TaskNode;
  lang: Lang;
  completedSet: ReadonlySet<string>;
  favoriteTaskSet: ReadonlySet<string>;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  activeFilter: TaskFilter;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
  onOpenDetails: (taskId: string) => void;
}

const STATUS_META: Record<
  TaskStatus,
  {
    icon: LucideIcon;
    accent: string;
    shell: string;
    iconClass: string;
    badge: string;
    ja: string;
    en: string;
  }
> = {
  completed: {
    icon: CheckCircle2,
    accent: 'bg-ok',
    shell: 'border-ok/30 bg-ok/[0.04] hover:border-ok/55',
    iconClass: 'text-ok',
    badge: 'status-completed',
    ja: '完了',
    en: 'Completed',
  },
  ready: {
    icon: Circle,
    accent: 'bg-amber',
    shell: 'border-amber/35 bg-amber/[0.05] hover:border-amber/60',
    iconClass: 'text-amber',
    badge: 'status-ready',
    ja: '受注可能',
    en: 'Ready',
  },
  locked: {
    icon: Lock,
    accent: 'bg-locked',
    shell: 'border-line bg-panel2/40 hover:border-locked/70',
    iconClass: 'text-muted',
    badge: 'status-locked',
    ja: 'ロック中',
    en: 'Locked',
  },
};

const ZOOM_STEPS = [0.72, 0.86, 1, 1.14, 1.28];
const DEFAULT_ZOOM_INDEX = 2;
const STAGE_WIDTH = 252;
const UNKNOWN_TRADER_KEY = '__unknown_trader__';

interface RoadmapTaskEntry {
  task: TaskNode;
  status: TaskStatus;
  favorite: boolean;
  priorityUnlock: boolean;
  itemObjectiveCount: number;
  dimmed: boolean;
  isTarget: boolean;
  onTargetRoute: boolean;
  onFavoriteRoute: boolean;
  downstreamCount: number;
}

interface RoadmapTraderGroup {
  key: string;
  label: string;
  tasks: RoadmapTaskEntry[];
}

interface RoadmapStage {
  depth: number;
  groups: RoadmapTraderGroup[];
  total: number;
  completed: number;
  matched: number;
  hasTarget: boolean;
}

function collectRouteIds(graph: TaskGraph, startIds: Iterable<string>): Set<string> {
  const ids = new Set<string>();
  const visitUp = (taskId: string) => {
    if (ids.has(taskId)) return;
    ids.add(taskId);
    const task = graph.byId.get(taskId);
    if (!task) return;
    for (const req of task.requirements) visitUp(req.taskId);
  };
  const visitDown = (taskId: string) => {
    if (ids.has(taskId)) return;
    ids.add(taskId);
    for (const childId of graph.unlocks.get(taskId) ?? []) visitDown(childId);
  };
  for (const id of startIds) {
    visitUp(id);
    visitDown(id);
  }
  return ids;
}

function collectTargetPrerequisiteIds(graph: TaskGraph, targetId: string): Set<string> {
  const ids = new Set<string>();
  const visit = (taskId: string) => {
    if (ids.has(taskId)) return;
    ids.add(taskId);
    const task = graph.byId.get(taskId);
    if (!task) return;
    for (const req of task.requirements) visit(req.taskId);
  };
  visit(targetId);
  return ids;
}

function unlockAcquisitionBadges(
  task: TaskNode,
  itemsById: ReadonlyMap<string, ItemModel>,
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>,
): { hasCash: boolean; hasBarter: boolean } {
  let hasCash = false;
  let hasBarter = false;
  for (const unlock of task.unlocks) {
    if (!hasCash) {
      const item = itemsById.get(unlock.itemId);
      if (item && item.cashOffers.length > 0) hasCash = true;
    }
    if (!hasBarter && (bartersByOfferedId.get(unlock.itemId) ?? []).length > 0) hasBarter = true;
    if (hasCash && hasBarter) break;
  }
  return { hasCash, hasBarter };
}

function preferredScrollBehavior(): ScrollBehavior {
  if (typeof window === 'undefined') return 'auto';
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function RoadmapTaskNode({
  entry,
  lang,
  itemsById,
  bartersByOfferedId,
  onFocusTask,
  onToggleFavoriteTask,
}: {
  entry: RoadmapTaskEntry;
  lang: Lang;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  onFocusTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
}) {
  const { task, status } = entry;
  const meta = STATUS_META[status];
  const StatusIcon = meta.icon;
  const statusLabel = text(lang, meta.ja, meta.en);
  const { hasCash, hasBarter } = unlockAcquisitionBadges(task, itemsById, bartersByOfferedId);

  return (
    <div
      data-roadmap-task={task.id}
      className={classNames(
        'group relative flex overflow-hidden rounded-md border transition-colors',
        meta.shell,
        entry.isTarget && 'outline outline-2 outline-offset-1 outline-amber/70',
        !entry.isTarget && entry.onTargetRoute && 'ring-1 ring-amber/40',
        !entry.isTarget && !entry.onTargetRoute && entry.onFavoriteRoute && 'ring-1 ring-amber/25',
        entry.dimmed && 'opacity-30',
      )}
    >
      <span className={classNames('absolute inset-y-0 left-0 w-[3px]', meta.accent)} aria-hidden="true" />

      <button
        type="button"
        onClick={() => onFocusTask(task.id)}
        title={task.name}
        aria-label={`${task.name} / ${task.trader?.name ?? '—'} / ${statusLabel}`}
        className="flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-2 pl-3.5 text-left"
      >
        <span className="flex items-start gap-1.5">
          <StatusIcon className={classNames('mt-0.5 h-3.5 w-3.5 shrink-0', meta.iconClass)} aria-hidden="true" />
          <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-snug text-ink">
            {task.name}
          </span>
          {entry.priorityUnlock && (
            <span
              className="shrink-0"
              title={text(lang, '優先アイテムを解放', 'Unlocks a priority item')}
              aria-label={text(lang, '優先アイテムを解放', 'Unlocks a priority item')}
            >
              <Star className="mt-0.5 h-3 w-3 fill-amber text-amber" />
            </span>
          )}
        </span>

        <span className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="flex min-w-0 items-center gap-1.5">
            {task.map ? (
              <>
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{task.map.name}</span>
              </>
            ) : (
              <UserRound className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span className="shrink-0">Lv.{task.minPlayerLevel}</span>
          </span>
          {(hasCash || hasBarter) && (
            <span className="flex shrink-0 items-center gap-1.5">
              {hasCash && (
                <span
                  title={text(lang, '現金購入あり', 'Cash purchase available')}
                  aria-label={text(lang, '現金購入あり', 'Cash purchase available')}
                >
                  <Coins className="h-3 w-3 text-ok" aria-hidden="true" />
                </span>
              )}
              {hasBarter && (
                <span
                  title={text(lang, '物々交換あり', 'Barter available')}
                  aria-label={text(lang, '物々交換あり', 'Barter available')}
                >
                  <ArrowLeftRight className="h-3 w-3 text-amber" aria-hidden="true" />
                </span>
              )}
            </span>
          )}
        </span>

        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
          <span
            className={classNames(
              'inline-flex items-center gap-1 text-muted',
              task.requirements.length === 0 && 'opacity-65',
            )}
            title={text(lang, `前提 ${task.requirements.length}`, `${task.requirements.length} prerequisite(s)`)}
          >
            <GitBranch className="h-3 w-3" />
            {text(lang, `前提 ${task.requirements.length}`, `${task.requirements.length} pre`)}
          </span>
          <span
            className={classNames(
              'inline-flex items-center gap-1 text-muted',
              entry.downstreamCount === 0 && 'opacity-65',
            )}
            title={text(lang, `派生 ${entry.downstreamCount}`, `${entry.downstreamCount} unlock(s)`)}
          >
            <Unlock className="h-3 w-3" />
            {text(lang, `解放 ${entry.downstreamCount}`, `${entry.downstreamCount} unlock`)}
          </span>
          {entry.itemObjectiveCount > 0 && (
            <span
              className="inline-flex items-center gap-1 text-muted"
              title={text(lang, `要求品 ${entry.itemObjectiveCount}`, `${entry.itemObjectiveCount} item objective(s)`)}
            >
              <Package className="h-3 w-3" />
              {text(lang, `要求品 ${entry.itemObjectiveCount}`, `${entry.itemObjectiveCount} item`)}
            </span>
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onToggleFavoriteTask(task.id)}
        aria-pressed={entry.favorite}
        aria-label={
          entry.favorite
            ? text(lang, 'お気に入りから外す', 'Remove from favorites')
            : text(lang, 'お気に入りに追加', 'Add to favorites')
        }
        title={entry.favorite ? text(lang, 'お気に入り解除', 'Unfavorite') : text(lang, 'お気に入り', 'Favorite')}
        className="flex w-7 shrink-0 items-center justify-center border-l border-line/60 transition-colors hover:bg-amber/10"
      >
        <Star
          className={classNames('h-3.5 w-3.5', entry.favorite ? 'fill-amber text-amber' : 'text-muted/50')}
        />
      </button>
    </div>
  );
}

function RoadmapTraderGroup({
  group,
  groupKey,
  collapsed,
  lang,
  itemsById,
  bartersByOfferedId,
  onToggleGroup,
  onFocusTask,
  onToggleFavoriteTask,
}: {
  group: RoadmapTraderGroup;
  groupKey: string;
  collapsed: boolean;
  lang: Lang;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  onToggleGroup: (key: string) => void;
  onFocusTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
}) {
  const matched = group.tasks.filter((entry) => !entry.dimmed).length;
  const hasTarget = group.tasks.some((entry) => entry.isTarget);

  return (
    <div className="border-b border-line/40 last:border-b-0">
      <button
        type="button"
        onClick={() => onToggleGroup(groupKey)}
        aria-expanded={!collapsed}
        className="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left transition-colors hover:bg-panel2/50"
      >
        <ChevronRight
          className={classNames(
            'h-3.5 w-3.5 shrink-0 text-muted transition-transform',
            !collapsed && 'rotate-90',
          )}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted">
          {group.label}
        </span>
        {hasTarget && (
          <Flag
            className="h-3 w-3 shrink-0 text-amber"
            aria-label={text(lang, '選択中のタスクを含む', 'Contains the focused task')}
          />
        )}
        {matched !== group.tasks.length && (
          <span
            className={classNames(
              'shrink-0 text-xs',
              matched > 0 ? 'text-amber-soft' : 'text-muted',
            )}
            title={text(lang, `一致 ${matched} 件`, `${matched} matching`)}
          >
            {matched}
          </span>
        )}
        <span className="shrink-0 text-xs text-muted">{group.tasks.length}</span>
      </button>

      {!collapsed && (
        <div className="space-y-1.5 pb-1.5">
          {group.tasks.map((entry) => (
            <RoadmapTaskNode
              key={entry.task.id}
              entry={entry}
              lang={lang}
              itemsById={itemsById}
              bartersByOfferedId={bartersByOfferedId}
              onFocusTask={onFocusTask}
              onToggleFavoriteTask={onToggleFavoriteTask}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RoadmapStageColumn({
  stage,
  lang,
  itemsById,
  bartersByOfferedId,
  collapsedGroups,
  onToggleGroup,
  onFocusTask,
  onToggleFavoriteTask,
}: {
  stage: RoadmapStage;
  lang: Lang;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  collapsedGroups: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onFocusTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
}) {
  const ratio = stage.total > 0 ? Math.round((stage.completed / stage.total) * 100) : 0;
  const filtered = stage.matched !== stage.total;

  return (
    <section
      data-roadmap-stage={stage.depth}
      className="relative flex shrink-0 flex-col"
      style={{ width: STAGE_WIDTH }}
      aria-label={text(lang, `第${stage.depth + 1}段階`, `Stage ${stage.depth + 1}`)}
    >
      <header className="sticky top-0 z-10 rounded-lg border border-line bg-panel px-3 py-2 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-muted">{text(lang, '段階', 'Stage')}</span>
          <span className="font-mono text-sm font-semibold leading-none text-ink">
            {stage.depth + 1}
          </span>
          {stage.hasTarget && (
            <Flag
              className="h-3 w-3 shrink-0 text-amber"
              aria-label={text(lang, '選択中のタスクを含む', 'Contains the focused task')}
            />
          )}
          <span className="ml-auto font-mono text-xs text-muted">
            {stage.completed}/{stage.total}
          </span>
        </div>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slot">
          <div className="h-full rounded-full bg-ok transition-[width]" style={{ width: `${ratio}%` }} />
        </div>
        {filtered && (
          <div className="mt-1 text-right text-xs text-amber-soft">
            {text(lang, `一致 ${stage.matched} 件`, `${stage.matched} matching`)}
          </div>
        )}
      </header>

      <div className="mt-2">
        {stage.groups.map((group) => {
          const groupKey = `${stage.depth}:${group.key}`;
          return (
            <RoadmapTraderGroup
              key={groupKey}
              group={group}
              groupKey={groupKey}
              collapsed={collapsedGroups.has(groupKey)}
              lang={lang}
              itemsById={itemsById}
              bartersByOfferedId={bartersByOfferedId}
              onToggleGroup={onToggleGroup}
              onFocusTask={onFocusTask}
              onToggleFavoriteTask={onToggleFavoriteTask}
            />
          );
        })}
      </div>
    </section>
  );
}

export function TaskRoadmapView({
  graph,
  target,
  lang,
  completedSet,
  favoriteTaskSet,
  itemsById,
  bartersByOfferedId,
  activeFilter,
  onFocusTask,
  onToggleTask,
  onToggleFavoriteTask,
  onOpenDetails,
}: TaskRoadmapViewProps) {
  const [query, setQuery] = useState('');
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set());
  const scale = ZOOM_STEPS[zoomIndex] ?? 1;

  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    active: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const targetRouteIds = useMemo(
    () => collectTargetPrerequisiteIds(graph, target.id),
    [graph, target.id],
  );
  const favoriteRouteIds = useMemo(
    () => collectRouteIds(graph, favoriteTaskSet),
    [graph, favoriteTaskSet],
  );

  const searchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const task of graph.tasks) {
      const parts: string[] = [task.name, task.trader?.name ?? '', task.map?.name ?? ''];
      for (const unlock of task.unlocks) parts.push(unlock.itemName, unlock.shortName);
      for (const objective of task.objectives) {
        parts.push(objective.description);
        if (objective.item) parts.push(objective.item.name, objective.item.shortName);
        for (const item of objective.items) parts.push(item.name, item.shortName);
      }
      index.set(task.id, parts.join(' ').toLowerCase());
    }
    return index;
  }, [graph.tasks]);

  const { stages, totalMatches, targetLocation } = useMemo(() => {
    const depths = computeDependencyDepths(graph);
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const locale = lang === 'ja' ? 'ja' : 'en';

    const matchesFilter = (task: TaskNode): boolean => {
      switch (activeFilter) {
        case 'ready':
          return getTaskStatus(graph, task, completedSet) === 'ready';
        case 'completed':
          return completedSet.has(task.id);
        case 'incomplete':
          return !completedSet.has(task.id);
        case 'favorites':
          return favoriteTaskSet.has(task.id);
        default:
          return true;
      }
    };

    const matchesSearch = (task: TaskNode): boolean => {
      if (tokens.length === 0) return true;
      const haystack = searchIndex.get(task.id) ?? '';
      return tokens.every((token) => haystack.includes(token));
    };

    const buckets = new Map<number, RoadmapTaskEntry[]>();
    let matched = 0;
    let maxDepth = -1;

    for (const task of graph.tasks) {
      const depth = depths.get(task.id) ?? 0;
      if (depth > maxDepth) maxDepth = depth;
      const dimmed = !matchesFilter(task) || !matchesSearch(task);
      if (!dimmed) matched += 1;
      const downstreamCount = graph.unlocks.get(task.id)?.length ?? 0;
      const list = buckets.get(depth);
      const entry: RoadmapTaskEntry = {
        task,
        status: getTaskStatus(graph, task, completedSet),
        favorite: favoriteTaskSet.has(task.id),
        priorityUnlock: task.unlocks.some((unlock) => matchPriorityItem(unlock.itemName) !== null),
        itemObjectiveCount: task.objectives.filter(
          (objective) => objective.item !== null || objective.items.length > 0,
        ).length,
        dimmed,
        isTarget: task.id === target.id,
        onTargetRoute: targetRouteIds.has(task.id),
        onFavoriteRoute: !targetRouteIds.has(task.id) && favoriteRouteIds.has(task.id),
        downstreamCount,
      };
      if (list) list.push(entry);
      else buckets.set(depth, [entry]);
    }

    const nextStages: RoadmapStage[] = [];
    for (let depth = 0; depth <= maxDepth; depth += 1) {
      const entries = (buckets.get(depth) ?? [])
        .slice()
        .sort(
          (a, b) =>
            a.task.minPlayerLevel - b.task.minPlayerLevel ||
            a.task.name.localeCompare(b.task.name, locale),
        );

      const groupsByKey = new Map<string, RoadmapTraderGroup>();
      for (const entry of entries) {
        const key = entry.task.trader?.id ?? UNKNOWN_TRADER_KEY;
        let group = groupsByKey.get(key);
        if (!group) {
          group = {
            key,
            label: entry.task.trader?.name ?? text(lang, 'トレーダー不明', 'No trader'),
            tasks: [],
          };
          groupsByKey.set(key, group);
        }
        group.tasks.push(entry);
      }

      const groups = Array.from(groupsByKey.values()).sort((a, b) => {
        const aUnknown = a.key === UNKNOWN_TRADER_KEY ? 1 : 0;
        const bUnknown = b.key === UNKNOWN_TRADER_KEY ? 1 : 0;
        if (aUnknown !== bUnknown) return aUnknown - bUnknown;
        return a.label.localeCompare(b.label, locale);
      });

      nextStages.push({
        depth,
        groups,
        total: entries.length,
        completed: entries.filter((entry) => entry.status === 'completed').length,
        matched: entries.filter((entry) => !entry.dimmed).length,
        hasTarget: entries.some((entry) => entry.isTarget),
      });
    }

    let location: { depth: number; groupKey: string } | null = null;
    for (const stage of nextStages) {
      const group = stage.groups.find((candidate) => candidate.tasks.some((entry) => entry.isTarget));
      if (group) {
        location = { depth: stage.depth, groupKey: group.key };
        break;
      }
    }

    return { stages: nextStages, totalMatches: matched, targetLocation: location };
  }, [
    graph,
    completedSet,
    favoriteTaskSet,
    activeFilter,
    query,
    target.id,
    lang,
    searchIndex,
    targetRouteIds,
    favoriteRouteIds,
  ]);

  const overall = useMemo(() => {
    let completed = 0;
    let ready = 0;
    for (const task of graph.tasks) {
      const status = getTaskStatus(graph, task, completedSet);
      if (status === 'completed') completed += 1;
      else if (status === 'ready') ready += 1;
    }
    return { total: graph.tasks.length, completed, ready };
  }, [graph, completedSet]);

  const targetStatus = getTaskStatus(graph, target, completedSet);
  const targetMeta = STATUS_META[targetStatus];
  const TargetStatusIcon = targetMeta.icon;
  const targetFavorite = favoriteTaskSet.has(target.id);
  const targetItemCount = target.objectives.filter(
    (objective) => objective.item !== null || objective.items.length > 0,
  ).length;
  const progress = overall.total > 0 ? Math.round((overall.completed / overall.total) * 100) : 0;

  const ensureTaskVisible = useCallback((taskId: string, behavior: ScrollBehavior) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(taskId)
        : taskId.replace(/["\\]/g, '\\$&');
    const node = viewport.querySelector<HTMLElement>(`[data-roadmap-task="${escapedId}"]`);
    if (!node) return;
    const viewRect = viewport.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    const fullyVisible =
      nodeRect.top >= viewRect.top + 8 &&
      nodeRect.bottom <= viewRect.bottom - 8 &&
      nodeRect.left >= viewRect.left + 8 &&
      nodeRect.right <= viewRect.right - 8;
    if (fullyVisible) return;

    viewport.scrollTo({
      left: viewport.scrollLeft + (nodeRect.left - viewRect.left) - (viewport.clientWidth - nodeRect.width) / 2,
      top: viewport.scrollTop + (nodeRect.top - viewRect.top) - Math.min(120, viewport.clientHeight / 3),
      behavior,
    });
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => ensureTaskVisible(target.id, 'auto'));
    return () => window.cancelAnimationFrame(frame);
  }, [target.id, ensureTaskVisible]);

  // Keep the canvas point under the viewport centre stable while zooming.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const anchor = zoomAnchorRef.current;
    if (!viewport || !anchor) return;
    zoomAnchorRef.current = null;
    viewport.scrollLeft = anchor.x * scale - viewport.clientWidth / 2;
    viewport.scrollTop = anchor.y * scale - viewport.clientHeight / 2;
  }, [scale]);

  const changeZoom = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(ZOOM_STEPS.length - 1, nextIndex));
    if (clamped === zoomIndex) return;
    const viewport = viewportRef.current;
    if (viewport) {
      zoomAnchorRef.current = {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / scale,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / scale,
      };
    }
    setZoomIndex(clamped);
  };

  const panViewport = (dx: number, dy: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollBy({ left: dx, top: dy, behavior: preferredScrollBehavior() });
  };

  const panByViewport = (xRatio: number, yRatio: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    panViewport(viewport.clientWidth * xRatio, viewport.clientHeight * yRatio);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const locateTarget = () => {
    if (targetLocation) {
      const key = `${targetLocation.depth}:${targetLocation.groupKey}`;
      setCollapsedGroups((previous) => {
        if (!previous.has(key)) return previous;
        const next = new Set(previous);
        next.delete(key);
        return next;
      });
      const viewport = viewportRef.current;
      if (viewport) {
        const stageElement = viewport.querySelector<HTMLElement>(
          `[data-roadmap-stage="${targetLocation.depth}"]`,
        );
        if (stageElement) {
          const viewRect = viewport.getBoundingClientRect();
          const stageRect = stageElement.getBoundingClientRect();
          viewport.scrollLeft += stageRect.left - viewRect.left - 24;
        }
      }
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => ensureTaskVisible(target.id, preferredScrollBehavior()));
    });
  };

  // Mouse drag pans the canvas; touch uses native overflow scrolling. Capture
  // only starts after a small threshold so ordinary node clicks still fire.
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('input, textarea, select, option, button')) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
      active: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.active) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.active = true;
      viewport.classList.add('is-panning');
      viewport.setPointerCapture(event.pointerId);
      window.getSelection()?.removeAllRanges();
    }

    event.preventDefault();
    viewport.scrollLeft = drag.scrollLeft - dx;
    viewport.scrollTop = drag.scrollTop - dy;
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.classList.remove('is-panning');
      if (viewport.hasPointerCapture(event.pointerId)) {
        viewport.releasePointerCapture(event.pointerId);
      }
    }
    if (drag.active) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    dragRef.current = null;
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleViewportKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const step = 120;
    const behavior = preferredScrollBehavior();
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        viewport.scrollBy({ left: -step, behavior });
        break;
      case 'ArrowRight':
        event.preventDefault();
        viewport.scrollBy({ left: step, behavior });
        break;
      case 'ArrowUp':
        event.preventDefault();
        viewport.scrollBy({ top: -step, behavior });
        break;
      case 'ArrowDown':
        event.preventDefault();
        viewport.scrollBy({ top: step, behavior });
        break;
      case 'Home':
        event.preventDefault();
        viewport.scrollTo({ left: 0, top: 0, behavior });
        break;
      default:
        break;
    }
  };

  const filterActive = activeFilter !== 'all';
  const queryActive = query.trim().length > 0;

  return (
    <section className="panel overflow-hidden">
      <header className="border-b border-line px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-wide">
              <Route className="h-4 w-4 text-amber" />
              {text(lang, 'タスクロードマップ', 'Task Roadmap')}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              {text(
                lang,
                `前提の深さで ${stages.length} 段階に整理しています。左から右へ進み、各段階はトレーダー別に並びます。`,
                `Arranged into ${stages.length} stages by prerequisite depth. Progress left to right; traders are grouped inside each stage.`,
              )}
            </p>
          </div>

          <div className="w-full min-w-[180px] max-w-xs">
            <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
              <span>
                {text(lang, '完了', 'Completed')}{' '}
                <span className="font-mono text-ink">
                  {overall.completed}/{overall.total}
                </span>
              </span>
              <span className="font-mono">{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slot">
              <div className="h-full rounded-full bg-ok transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-ok" /> {text(lang, '完了', 'Completed')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber" /> {text(lang, '受注可能', 'Ready')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-locked" /> {text(lang, 'ロック中', 'Locked')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Star className="h-3 w-3 fill-amber text-amber" /> {text(lang, 'お気に入り', 'Favorite')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Flag className="h-3 w-3 text-amber" /> {text(lang, '選択中', 'Focus')}
          </span>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 sm:px-4">
        <label className="relative min-w-[190px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('');
            }}
            placeholder={text(lang, 'タスク・トレーダー・報酬で検索', 'Search tasks, traders, rewards')}
            aria-label={text(lang, 'ロードマップ内のタスク検索', 'Search tasks in the roadmap')}
            className="input h-9 py-1.5 pl-8 pr-8 text-[13px]"
          />
          {queryActive && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={text(lang, '検索をクリア', 'Clear search')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div
            className="flex overflow-hidden rounded-md border border-line bg-panel2/40"
            role="group"
            aria-label={text(lang, 'スクロール移動', 'Scroll controls')}
          >
            <button
              type="button"
              onClick={() => panByViewport(-0.6, 0)}
              aria-label={text(lang, '左に移動', 'Pan left')}
              title={text(lang, '左に移動', 'Pan left')}
              className="flex h-8 w-8 items-center justify-center border-r border-line text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => panByViewport(0, -0.6)}
              aria-label={text(lang, '上に移動', 'Pan up')}
              title={text(lang, '上に移動', 'Pan up')}
              className="flex h-8 w-8 items-center justify-center border-r border-line text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => panByViewport(0, 0.6)}
              aria-label={text(lang, '下に移動', 'Pan down')}
              title={text(lang, '下に移動', 'Pan down')}
              className="flex h-8 w-8 items-center justify-center border-r border-line text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => panByViewport(0.6, 0)}
              aria-label={text(lang, '右に移動', 'Pan right')}
              title={text(lang, '右に移動', 'Pan right')}
              className="flex h-8 w-8 items-center justify-center border-r border-line text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const viewport = viewportRef.current;
                if (!viewport) return;
                viewport.scrollTo({ left: 0, top: 0, behavior: preferredScrollBehavior() });
              }}
              aria-label={text(lang, '先頭に戻る', 'Go to start')}
              title={text(lang, '先頭に戻る', 'Go to start')}
              className="flex h-8 w-8 items-center justify-center text-muted transition-colors hover:bg-panel2 hover:text-ink"
            >
              <Home className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={locateTarget}
            className="btn h-8 gap-1.5 px-2.5 py-0 text-xs"
            title={text(lang, '選択中のタスクを表示', 'Show the focused task')}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {text(lang, '選択中へ', 'Focus')}
          </button>

          <div
            className="flex overflow-hidden rounded-md border border-line bg-panel2/40"
            role="group"
            aria-label={text(lang, 'ズーム', 'Zoom')}
          >
            <button
              type="button"
              onClick={() => changeZoom(zoomIndex - 1)}
              disabled={zoomIndex === 0}
              aria-label={text(lang, '縮小', 'Zoom out')}
              title={text(lang, '縮小', 'Zoom out')}
              className="flex h-8 w-8 items-center justify-center border-r border-line text-muted transition-colors hover:bg-panel2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => changeZoom(DEFAULT_ZOOM_INDEX)}
              aria-label={text(lang, 'ズームを100%に戻す', 'Reset zoom to 100%')}
              title={text(lang, 'ズームを100%に戻す', 'Reset zoom to 100%')}
              className="h-8 w-12 border-r border-line font-mono text-xs text-ink transition-colors hover:bg-panel2"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => changeZoom(zoomIndex + 1)}
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              aria-label={text(lang, '拡大', 'Zoom in')}
              title={text(lang, '拡大', 'Zoom in')}
              className="flex h-8 w-8 items-center justify-center text-muted transition-colors hover:bg-panel2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {(queryActive || filterActive) && (
        <div
          className={classNames(
            'flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs',
            totalMatches === 0 ? 'bg-amber/5 text-amber-soft' : 'bg-base/30 text-muted',
          )}
        >
          <span>
            {text(lang, '一致', 'Matches')} {totalMatches} / {overall.total}
          </span>
          <span>
            {totalMatches === 0
              ? text(lang, '検索語または絞り込みを変更してください', 'Adjust the search or filter')
              : text(lang, '非該当タスクは淡色表示', 'Non-matching tasks are dimmed')}
          </span>
        </div>
      )}

      <div
        ref={viewportRef}
        role="region"
        tabIndex={0}
        aria-label={text(lang, 'タスクロードマップのスクロール領域', 'Scrollable task roadmap')}
        className="roadmap-pan roadmap-canvas relative overflow-auto border-y border-line bg-base/60"
        style={{ height: 'clamp(440px, 66vh, 720px)', touchAction: 'pan-x pan-y' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleClickCapture}
        onKeyDown={handleViewportKeyDown}
      >
        {stages.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted">
            {text(
              lang,
              '表示できるタスクがありません。',
              'No tasks are available to map.',
            )}
          </div>
        ) : (
          <div
            ref={contentRef}
            className="relative inline-flex items-stretch gap-4 p-4"
            style={{ zoom: scale }}
          >
            {stages.map((stage) => (
              <RoadmapStageColumn
                key={stage.depth}
                stage={stage}
                lang={lang}
                itemsById={itemsById}
                bartersByOfferedId={bartersByOfferedId}
                collapsedGroups={collapsedGroups}
                onToggleGroup={toggleGroup}
                onFocusTask={onFocusTask}
                onToggleFavoriteTask={onToggleFavoriteTask}
              />
            ))}
          </div>
        )}
      </div>

      <footer className="bg-panel/70">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span
            className={classNames(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
              targetMeta.badge,
            )}
          >
            <TargetStatusIcon className="h-4 w-4" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-ink">{target.name}</span>
              <span
                className={classNames(
                  'shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium',
                  targetMeta.badge,
                )}
              >
                {text(lang, targetMeta.ja, targetMeta.en)}
              </span>
              {targetFavorite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber text-amber" />}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <UserRound className="h-3 w-3" />
                {target.trader?.name ?? '—'}
              </span>
              <span>Lv.{target.minPlayerLevel}</span>
              {target.map && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {target.map.name}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <GitBranch className="h-3 w-3" />
                {text(lang, `前提 ${target.requirements.length}`, `${target.requirements.length} pre`)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Unlock className="h-3 w-3" />
                {text(lang, `解放 ${target.unlocks.length}`, `${target.unlocks.length} unlock`)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Coins className="h-3 w-3" />
                {text(lang, `要求品 ${targetItemCount}`, `${targetItemCount} items`)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavoriteTask(target.id)}
              aria-pressed={targetFavorite}
              aria-label={
                targetFavorite
                  ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                  : text(lang, 'お気に入りに追加', 'Add to favorites')
              }
              className={classNames(
                'btn h-8 w-8 px-0 py-0',
                targetFavorite && 'border-amber/50 bg-amber/10 text-amber',
              )}
            >
              <Star className={classNames('h-4 w-4', targetFavorite && 'fill-amber')} />
            </button>
            <button
              type="button"
              onClick={() => onToggleTask(target.id)}
              className={classNames(
                'btn h-8 gap-1.5 px-3 py-0 text-xs',
                targetStatus === 'completed' ? 'btn-ok' : 'btn-amber',
              )}
            >
              {targetStatus === 'completed' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {text(lang, '未完了に戻す', 'Mark incomplete')}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {text(lang, '完了にする', 'Mark completed')}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenDetails(target.id)}
              className="btn btn-amber h-8 gap-1.5 px-3 py-0 text-xs"
            >
              {text(lang, '詳細を見る', 'Open details')}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="border-t border-line/60 px-4 py-2 text-xs text-muted">
          {text(
            lang,
            '背景をドラッグまたはスワイプで移動、ノードを選択してフォーカス、トレーダー行をクリックで折りたたみます。',
            'Drag or swipe the canvas to pan, select a node to focus, and click a trader row to collapse it.',
          )}
        </div>
      </footer>
    </section>
  );
}

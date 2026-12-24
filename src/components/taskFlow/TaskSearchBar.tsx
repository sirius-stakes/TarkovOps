import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Info,
  Lock,
  Route,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  Lang,
  TaskNode,
  TaskStatus,
} from '../../types/tarkov';
import type { PrerequisiteRoute, TaskGraph } from '../../services/taskGraphService';
import {
  buildRequiredItemIndex,
  buildUnlockIndex,
  computePrerequisiteRoute,
  getTaskStatus,
  searchRequiredItems,
  searchUnlockEntries,
} from '../../services/taskGraphService';
import { classNames, text } from '../../utils/format';
import { ItemIcon } from '../common/ItemIcon';

export type TaskFilter = 'all' | 'ready' | 'incomplete' | 'favorites';

export type SearchKind = 'all' | 'task' | 'unlock' | 'required';

const FILTER_ORDER: TaskFilter[] = ['all', 'ready', 'incomplete', 'favorites'];

const FILTER_LABELS: Record<TaskFilter, { ja: string; en: string }> = {
  all: { ja: 'すべて', en: 'All' },
  ready: { ja: '受注可能', en: 'Ready' },
  incomplete: { ja: '未完了', en: 'Incomplete' },
  favorites: { ja: 'お気に入り', en: 'Favorites' },
};

const KIND_ORDER: SearchKind[] = ['all', 'task', 'unlock', 'required'];

const KIND_LABELS: Record<SearchKind, { ja: string; en: string }> = {
  all: { ja: 'すべて', en: 'All' },
  task: { ja: 'タスク', en: 'Tasks' },
  unlock: { ja: '解放アイテム', en: 'Unlock items' },
  required: { ja: '要求アイテム', en: 'Required items' },
};

const STATUS_META: Record<
  TaskStatus,
  { Icon: typeof CheckCircle2; className: string; ja: string; en: string }
> = {
  completed: { Icon: CheckCircle2, className: 'text-ok', ja: '完了', en: 'Completed' },
  ready: { Icon: Circle, className: 'text-amber', ja: '受注可能', en: 'Ready' },
  locked: { Icon: Lock, className: 'text-muted', ja: 'ロック中', en: 'Locked' },
};

const MAX_TASK_RESULTS = 40;
const MAX_ITEM_RESULTS = 60;

interface TargetSelection {
  key: string;
  kind: 'unlock' | 'required' | 'task';
  label: string;
  taskIds: string[];
}

interface TaskSearchBarProps {
  tasks: TaskNode[];
  graph: TaskGraph;
  lang: Lang;
  filter: TaskFilter;
  counts: Record<TaskFilter, number>;
  completedSet: ReadonlySet<string>;
  favoriteTaskSet: ReadonlySet<string>;
  favoriteItemSet: ReadonlySet<string>;
  onFilterChange: (filter: TaskFilter) => void;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
  onToggleFavoriteItem: (itemId: string) => void;
}

function buildTaskHaystack(task: TaskNode): string {
  const parts: string[] = [
    task.name,
    task.trader?.name ?? '',
    task.trader?.normalizedName ?? '',
    task.map?.name ?? '',
    task.map?.normalizedName ?? '',
  ];
  for (const objective of task.objectives) {
    parts.push(objective.description);
    for (const map of objective.maps) parts.push(map.name, map.normalizedName);
    for (const zone of objective.zones) {
      if (zone.map) parts.push(zone.map.name, zone.map.normalizedName);
    }
    for (const location of objective.possibleLocations) {
      if (location.map) parts.push(location.map.name, location.map.normalizedName);
    }
    const objectiveItems =
      objective.items.length > 0
        ? objective.items
        : objective.item
          ? [objective.item]
          : [];
    for (const item of objectiveItems) {
      parts.push(
        item.name,
        item.shortName,
        item.localizedName,
        item.localizedShortName,
        item.categories.join(' '),
      );
    }
    for (const key of objective.requiredKeys) {
      parts.push(key.name, key.shortName, key.localizedName, key.localizedShortName);
    }
  }
  for (const unlock of task.unlocks) {
    parts.push(
      unlock.itemName,
      unlock.shortName,
      unlock.localizedName,
      unlock.localizedShortName,
      unlock.categories.join(' '),
      unlock.traderName,
    );
  }
  return parts.join(' ').toLowerCase();
}

function matchesTokens(haystack: string, tokens: string[]): boolean {
  return tokens.every((token) => haystack.includes(token));
}

function matchesTaskFilter(
  task: TaskNode,
  filter: TaskFilter,
  graph: TaskGraph,
  completedSet: ReadonlySet<string>,
  favoriteTaskSet: ReadonlySet<string>,
): boolean {
  switch (filter) {
    case 'ready':
      return getTaskStatus(graph, task, completedSet) === 'ready';
    case 'incomplete':
      return !completedSet.has(task.id);
    case 'favorites':
      return favoriteTaskSet.has(task.id);
    default:
      return true;
  }
}

export function TaskSearchBar({
  tasks,
  graph,
  lang,
  filter,
  counts,
  completedSet,
  favoriteTaskSet,
  favoriteItemSet,
  onFilterChange,
  onFocusTask,
  onToggleTask,
  onToggleFavoriteTask,
  onToggleFavoriteItem,
}: TaskSearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<SearchKind>('all');
  const [target, setTarget] = useState<TargetSelection | null>(null);
  const containerRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();
  const tokens = useMemo(
    () => trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean),
    [trimmedQuery],
  );
  const favoritesMode = filter === 'favorites';

  const unlockIndex = useMemo(() => buildUnlockIndex(tasks), [tasks]);
  const requiredIndex = useMemo(() => buildRequiredItemIndex(tasks), [tasks]);

  const taskHaystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) map.set(task.id, buildTaskHaystack(task));
    return map;
  }, [tasks]);

  const taskResults = useMemo(() => {
    const statusOrder: Record<TaskStatus, number> = { ready: 0, locked: 1, completed: 2 };
    const rows = tasks
      .filter((task) => {
        if (!matchesTaskFilter(task, filter, graph, completedSet, favoriteTaskSet)) return false;
        if (tokens.length === 0) return true;
        return matchesTokens(taskHaystacks.get(task.id) ?? '', tokens);
      })
      .map((task) => ({ task, status: getTaskStatus(graph, task, completedSet) }));
    rows.sort((a, b) => {
      const statusDiff = statusOrder[a.status] - statusOrder[b.status];
      if (statusDiff !== 0) return statusDiff;
      return a.task.name.localeCompare(b.task.name, lang === 'ja' ? 'ja' : 'en');
    });
    return rows;
  }, [tasks, filter, graph, completedSet, favoriteTaskSet, tokens, taskHaystacks, lang]);

  const unlockMatches = useMemo(() => {
    if (!trimmedQuery && !favoritesMode) return [];
    const matched = trimmedQuery ? searchUnlockEntries(unlockIndex, trimmedQuery) : unlockIndex;
    return matched.filter((entry) => {
      if (favoritesMode) {
        return entry.itemId !== null && favoriteItemSet.has(entry.itemId);
      }
      if (filter === 'all') return true;
      return entry.sources.some((source) => {
        const task = graph.byId.get(source.taskId);
        return task
          ? matchesTaskFilter(task, filter, graph, completedSet, favoriteTaskSet)
          : false;
      });
    });
  }, [
    trimmedQuery,
    favoritesMode,
    unlockIndex,
    filter,
    graph,
    completedSet,
    favoriteTaskSet,
    favoriteItemSet,
  ]);

  const requiredMatches = useMemo(() => {
    if (!trimmedQuery && !favoritesMode) return [];
    const matched = trimmedQuery
      ? searchRequiredItems(requiredIndex, trimmedQuery)
      : requiredIndex;
    return matched.filter((entry) => {
      if (favoritesMode) return favoriteItemSet.has(entry.itemId);
      if (filter === 'all') return true;
      return entry.sources.some((source) => {
        const task = graph.byId.get(source.taskId);
        return task
          ? matchesTaskFilter(task, filter, graph, completedSet, favoriteTaskSet)
          : false;
      });
    });
  }, [
    trimmedQuery,
    favoritesMode,
    requiredIndex,
    filter,
    graph,
    completedSet,
    favoriteTaskSet,
    favoriteItemSet,
  ]);

  const showTasks = kind === 'all' || kind === 'task';
  const showUnlocks = kind === 'all' || kind === 'unlock';
  const showRequired = kind === 'all' || kind === 'required';

  const visibleTasks = showTasks ? taskResults.slice(0, MAX_TASK_RESULTS) : [];
  const unlockResults = showUnlocks ? unlockMatches.slice(0, MAX_ITEM_RESULTS) : [];
  const requiredResults = showRequired ? requiredMatches.slice(0, MAX_ITEM_RESULTS) : [];

  const route = useMemo<PrerequisiteRoute | null>(() => {
    if (!target || target.taskIds.length === 0) return null;
    const routes = target.taskIds
      .map((taskId) => computePrerequisiteRoute(graph, taskId, completedSet))
      .filter((entry) => entry.steps.length > 0 || graph.byId.has(entry.targetId));
    if (routes.length === 0) return null;
    routes.sort((a, b) => {
      if (a.incompleteCount !== b.incompleteCount) return a.incompleteCount - b.incompleteCount;
      return a.targetName.localeCompare(b.targetName);
    });
    return routes[0] ?? null;
  }, [target, graph, completedSet]);

  const remainingPrerequisiteCount = useCallback(
    (taskId: string): number => {
      const prerequisiteRoute = computePrerequisiteRoute(graph, taskId, completedSet);
      const taskDone = completedSet.has(taskId);
      return Math.max(0, prerequisiteRoute.incompleteCount - (taskDone ? 0 : 1));
    },
    [graph, completedSet],
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const selectTask = useCallback(
    (taskId: string, label: string) => {
      const selection: TargetSelection = {
        key: `task:${taskId}`,
        kind: 'task',
        label,
        taskIds: [taskId],
      };
      setTarget(selection);
      setOpen(false);
      if (selection.taskIds.length === 0) return;
      const routes = selection.taskIds
        .map((id) => computePrerequisiteRoute(graph, id, completedSet))
        .sort((a, b) => a.incompleteCount - b.incompleteCount);
      if (routes[0]) onFocusTask(routes[0].targetId);
    },
    [graph, completedSet, onFocusTask],
  );

  const selectTarget = useCallback(
    (selection: TargetSelection) => {
      setTarget(selection);
      setOpen(false);
      if (selection.taskIds.length === 0) return;
      const routes = selection.taskIds
        .map((taskId) => computePrerequisiteRoute(graph, taskId, completedSet))
        .sort((a, b) => a.incompleteCount - b.incompleteCount);
      if (routes[0]) onFocusTask(routes[0].targetId);
    },
    [graph, completedSet, onFocusTask],
  );

  const totalResults =
    (showTasks ? taskResults.length : 0) +
    (showUnlocks ? unlockMatches.length : 0) +
    (showRequired ? requiredMatches.length : 0);

  return (
    <section ref={containerRef} className="relative z-20 space-y-3">
      <div className="panel relative p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls="task-search-candidates"
            aria-autocomplete="list"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setOpen(false);
                inputRef.current?.blur();
              }
            }}
            placeholder={text(
              lang,
              'タスク名・解放/要求アイテム・トレーダー・マップを検索',
              'Search tasks, unlock/required items, traders, maps',
            )}
            aria-label={text(lang, 'タスク・アイテム統合検索', 'Unified task and item search')}
            className="input h-11 py-2 pl-10 pr-9 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
                setOpen(true);
              }}
              aria-label={text(lang, '入力をクリア', 'Clear search')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {open && (
          <div
            id="task-search-candidates"
            role="listbox"
            aria-label={text(lang, '検索候補', 'Search candidates')}
            className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-40 max-h-[min(72vh,600px)] overflow-y-auto rounded-lg border border-line bg-panel p-2.5 shadow-panel"
          >
            <div className="mb-2 space-y-2 border-b border-line pb-2.5">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label={text(lang, '検索対象の種別', 'Search entity type')}
              >
                {KIND_ORDER.map((key) => {
                  const active = kind === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setKind(key)}
                      className={classNames(
                        'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-amber/60 bg-amber/15 text-amber-soft'
                          : 'border-line bg-panel2/40 text-muted hover:border-ink/20 hover:text-ink',
                      )}
                    >
                      {text(lang, KIND_LABELS[key].ja, KIND_LABELS[key].en)}
                    </button>
                  );
                })}
              </div>
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label={text(lang, '状態フィルタ', 'Status filter')}
              >
                {FILTER_ORDER.map((key) => {
                  const active = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onFilterChange(key)}
                      aria-pressed={active}
                      className={classNames(
                        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-amber/60 bg-amber/15 text-amber-soft'
                          : 'border-line bg-panel2/40 text-muted hover:border-ink/20 hover:text-ink',
                      )}
                    >
                      {key === 'favorites' && (
                        <Star className={classNames('h-3 w-3', active && 'fill-amber')} />
                      )}
                      {text(lang, FILTER_LABELS[key].ja, FILTER_LABELS[key].en)}
                      <span
                        className={classNames(
                          'font-mono',
                          active ? 'text-amber-soft' : 'text-muted',
                        )}
                      >
                        {counts[key]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-muted">
                <span>{text(lang, '候補', 'Candidates')}</span>
                <span className="font-mono">
                  {totalResults} {text(lang, '件', '')}
                </span>
              </div>
            </div>

            {totalResults === 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-dashed border-line px-3 py-5 text-xs text-muted">
                <Info className="h-4 w-4 shrink-0" />
                {favoritesMode
                  ? text(
                      lang,
                      '条件に一致するお気に入りはありません。タスクやアイテムの星から追加できます。',
                      'No favorites match these filters. Add favorites from the star on tasks or items.',
                    )
                  : text(
                      lang,
                      '一致するデータがありません。別のキーワードやフィルタを試してください。',
                      'No matching data. Try another keyword or filter.',
                    )}
              </div>
            ) : (
              <div className="space-y-3">
                {visibleTasks.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between px-1 text-xs">
                      <span className="font-medium text-ink">
                        {favoritesMode
                          ? text(lang, 'お気に入りタスク', 'Favorite tasks')
                          : text(lang, 'タスク', 'Tasks')}
                      </span>
                      <span className="font-mono text-muted">
                        {taskResults.length}
                        {taskResults.length > visibleTasks.length
                          ? ` / ${text(lang, `上位${visibleTasks.length}件`, `top ${visibleTasks.length}`)}`
                          : ''}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {visibleTasks.map(({ task, status }) => {
                        const meta = STATUS_META[status];
                        const StatusIcon = meta.Icon;
                        const favorite = favoriteTaskSet.has(task.id);
                        const selected = target?.key === `task:${task.id}`;
                        return (
                          <div
                            key={task.id}
                            className={classNames(
                              'flex items-stretch rounded-md border transition-colors',
                              selected
                                ? 'border-amber/60 bg-amber/10'
                                : 'border-transparent hover:border-line hover:bg-panel2/70',
                            )}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() =>
                                selectTarget({
                                  key: `task:${task.id}`,
                                  kind: 'task',
                                  label: task.name,
                                  taskIds: [task.id],
                                })
                              }
                              className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left"
                            >
                              <StatusIcon
                                className={classNames('h-3.5 w-3.5 shrink-0', meta.className)}
                                aria-label={text(lang, meta.ja, meta.en)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-medium text-ink">
                                  {task.name}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted">
                                  {task.trader?.name ?? '—'} ·{' '}
                                  {task.map?.name ?? text(lang, '全マップ', 'Any map')} · Lv.
                                  {task.minPlayerLevel}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteTask(task.id)}
                              aria-pressed={favorite}
                              aria-label={
                                favorite
                                  ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                                  : text(lang, 'お気に入りに追加', 'Add to favorites')
                              }
                              className="flex w-9 shrink-0 items-center justify-center text-muted transition-colors hover:text-amber"
                            >
                              <Star
                                className={classNames('h-3.5 w-3.5', favorite && 'fill-amber text-amber')}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {unlockResults.length > 0 && (
                  <div className="border-t border-line pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between px-1 text-xs">
                      <span className="font-medium text-ink">
                        {favoritesMode
                          ? text(lang, 'お気に入りアイテム（解放）', 'Favorite unlock items')
                          : text(lang, '解放アイテム', 'Unlock items')}
                      </span>
                      <span className="font-mono text-muted">
                        {unlockMatches.length}
                        {unlockMatches.length > unlockResults.length
                          ? ` / ${text(
                              lang,
                              `上位${unlockResults.length}件`,
                              `top ${unlockResults.length}`,
                            )}`
                          : ''}
                      </span>
                    </div>
                    <div className={classNames('grid gap-1', favoritesMode ? '' : 'md:grid-cols-2')}>
                      {unlockResults.map((entry) => {
                        const selected = target?.key === `unlock:${entry.key}`;
                        const favorite = entry.itemId ? favoriteItemSet.has(entry.itemId) : false;
                        if (favoritesMode) {
                          return (
                            <div
                              key={entry.key}
                              className="rounded-md border border-line bg-panel2/40"
                            >
                              <div className="flex items-center gap-2.5 px-2.5 py-2">
                                <ItemIcon
                                  itemId={entry.itemId}
                                  iconLink={entry.iconLink}
                                  gridImageLink={entry.gridImageLink}
                                  name={entry.itemName}
                                  categories={entry.categories}
                                  size="sm"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1.5">
                                    {entry.priority && (
                                      <Star className="h-3 w-3 shrink-0 text-amber" />
                                    )}
                                    <span className="truncate text-[13px] font-medium text-ink">
                                      {entry.itemName}
                                    </span>
                                    <span className="shrink-0 text-xs text-muted">
                                      {entry.shortName}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 block text-xs text-muted">
                                    {text(lang, '解放元タスク', 'Unlocked by')} ·{' '}
                                    {entry.sources.length}
                                    {text(lang, '件', '')}
                                  </span>
                                </span>
                                {entry.itemId && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleFavoriteItem(entry.itemId as string)}
                                    aria-pressed={favorite}
                                    aria-label={
                                      favorite
                                        ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                                        : text(lang, 'お気に入りに追加', 'Add to favorites')
                                    }
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line/70 text-muted transition-colors hover:text-amber"
                                  >
                                    <Star
                                      className={classNames(
                                        'h-3.5 w-3.5',
                                        favorite && 'fill-amber text-amber',
                                      )}
                                    />
                                  </button>
                                )}
                              </div>
                              <ul className="space-y-1 border-t border-line/70 p-1.5">
                                {entry.sources.map((source) => {
                                  const remaining = remainingPrerequisiteCount(source.taskId);
                                  const taskSelected = target?.key === `task:${source.taskId}`;
                                  return (
                                    <li key={source.taskId}>
                                      <button
                                        type="button"
                                        onClick={() => selectTask(source.taskId, source.taskName)}
                                        aria-current={taskSelected ? 'true' : undefined}
                                        className={classNames(
                                          'flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors',
                                          taskSelected
                                            ? 'border-amber/60 bg-amber/10'
                                            : 'border-transparent hover:border-line hover:bg-panel2',
                                        )}
                                      >
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate text-[13px] font-medium text-ink">
                                            {source.taskName}
                                          </span>
                                          <span className="block truncate text-xs text-muted">
                                            {source.traderName} · LL{source.level}
                                          </span>
                                        </span>
                                        <span
                                          className={classNames(
                                            'shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium',
                                            remaining === 0
                                              ? 'border-ok/40 bg-ok/10 text-ok'
                                              : 'border-amber/40 bg-amber/10 text-amber-soft',
                                          )}
                                        >
                                          {remaining === 0
                                            ? text(lang, '前提完了', 'Prereqs done')
                                            : text(
                                                lang,
                                                `前提 残り${remaining}`,
                                                `${remaining} prereq left`,
                                              )}
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          );
                        }
                        const firstSource = entry.sources[0];
                        return (
                          <div
                            key={entry.key}
                            className={classNames(
                              'flex items-stretch rounded-md border transition-colors',
                              selected
                                ? 'border-amber/60 bg-amber/10'
                                : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                            )}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() =>
                                selectTarget({
                                  key: `unlock:${entry.key}`,
                                  kind: 'unlock',
                                  label: entry.itemName,
                                  taskIds: entry.sources.map((source) => source.taskId),
                                })
                              }
                              className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                            >
                              <ItemIcon
                                itemId={entry.itemId}
                                iconLink={entry.iconLink}
                                gridImageLink={entry.gridImageLink}
                                name={entry.itemName}
                                categories={entry.categories}
                                size="sm"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  {entry.priority && (
                                    <Star className="h-3 w-3 shrink-0 text-amber" />
                                  )}
                                  <span className="truncate text-[13px] font-medium text-ink">
                                    {entry.itemName}
                                  </span>
                                  <span className="shrink-0 text-xs text-muted">
                                    {entry.shortName}
                                  </span>
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted">
                                  {firstSource
                                    ? `${firstSource.taskName} · ${firstSource.traderName} LL${firstSource.level}`
                                    : text(
                                        lang,
                                        '対象タスクなし（直接購入・物々交換など）',
                                        'No task source (purchase, barter, or other route)',
                                      )}
                                  {entry.sources.length > 1 && ` +${entry.sources.length - 1}`}
                                </span>
                              </span>
                            </button>
                            {entry.itemId && (
                              <button
                                type="button"
                                onClick={() => onToggleFavoriteItem(entry.itemId as string)}
                                aria-pressed={favorite}
                                aria-label={
                                  favorite
                                    ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                                    : text(lang, 'お気に入りに追加', 'Add to favorites')
                                }
                                className="flex w-8 shrink-0 items-center justify-center border-l border-line/70 text-muted transition-colors hover:text-amber"
                              >
                                <Star
                                  className={classNames(
                                    'h-3.5 w-3.5',
                                    favorite && 'fill-amber text-amber',
                                  )}
                                />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {requiredResults.length > 0 && (
                  <div className="border-t border-line pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between px-1 text-xs">
                      <span className="font-medium text-ink">
                        {favoritesMode
                          ? text(lang, 'お気に入りアイテム（要求）', 'Favorite required items')
                          : text(lang, '要求アイテム', 'Required items')}
                      </span>
                      <span className="font-mono text-muted">
                        {requiredMatches.length}
                        {requiredMatches.length > requiredResults.length
                          ? ` / ${text(
                              lang,
                              `上位${requiredResults.length}件`,
                              `top ${requiredResults.length}`,
                            )}`
                          : ''}
                      </span>
                    </div>
                    <div className={classNames('grid gap-1', favoritesMode ? '' : 'md:grid-cols-2')}>
                      {requiredResults.map((entry) => {
                        const selected = target?.key === `required:${entry.key}`;
                        const favorite = favoriteItemSet.has(entry.itemId);
                        if (favoritesMode) {
                          return (
                            <div
                              key={entry.key}
                              className="rounded-md border border-line bg-panel2/40"
                            >
                              <div className="flex items-center gap-2.5 px-2.5 py-2">
                                <ItemIcon
                                  itemId={entry.itemId}
                                  iconLink={entry.iconLink}
                                  gridImageLink={entry.gridImageLink}
                                  name={entry.itemName}
                                  categories={entry.categories}
                                  size="sm"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1.5">
                                    {entry.priority && (
                                      <Star className="h-3 w-3 shrink-0 text-amber" />
                                    )}
                                    <span className="truncate text-[13px] font-medium text-ink">
                                      {entry.itemName}
                                    </span>
                                    <span className="shrink-0 text-xs text-muted">
                                      {entry.shortName}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 block text-xs text-muted">
                                    {text(lang, '必要タスク', 'Needed by')} ·{' '}
                                    {entry.sources.length}
                                    {text(lang, '件', '')}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onToggleFavoriteItem(entry.itemId)}
                                  aria-pressed={favorite}
                                  aria-label={
                                    favorite
                                      ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                                      : text(lang, 'お気に入りに追加', 'Add to favorites')
                                  }
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line/70 text-muted transition-colors hover:text-amber"
                                >
                                  <Star
                                    className={classNames(
                                      'h-3.5 w-3.5',
                                      favorite && 'fill-amber text-amber',
                                    )}
                                  />
                                </button>
                              </div>
                              <ul className="space-y-1 border-t border-line/70 p-1.5">
                                {entry.sources.map((source, sourceIndex) => (
                                  <li
                                    key={`${source.taskId}-${source.count ?? 'x'}-${sourceIndex}`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => selectTask(source.taskId, source.taskName)}
                                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-panel2"
                                    >
                                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                                        {source.taskName}
                                      </span>
                                      {source.count !== null && (
                                        <span className="shrink-0 font-mono text-xs text-muted">
                                          ×{source.count}
                                        </span>
                                      )}
                                      {source.foundInRaid && (
                                        <span className="shrink-0 rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger">
                                          FiR
                                        </span>
                                      )}
                                      {source.optional && (
                                        <span className="shrink-0 rounded border border-line px-1.5 py-0.5 text-xs text-muted">
                                          {text(lang, '任意', 'Optional')}
                                        </span>
                                      )}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        }
                        const firstSource = entry.sources[0];
                        return (
                          <div
                            key={entry.key}
                            className={classNames(
                              'flex items-stretch rounded-md border transition-colors',
                              selected
                                ? 'border-amber/60 bg-amber/10'
                                : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                            )}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() =>
                                selectTarget({
                                  key: `required:${entry.key}`,
                                  kind: 'required',
                                  label: entry.itemName,
                                  taskIds: entry.sources.map((source) => source.taskId),
                                })
                              }
                              className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                            >
                              <ItemIcon
                                itemId={entry.itemId}
                                iconLink={entry.iconLink}
                                gridImageLink={entry.gridImageLink}
                                name={entry.itemName}
                                categories={entry.categories}
                                size="sm"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  {entry.priority && (
                                    <Star className="h-3 w-3 shrink-0 text-amber" />
                                  )}
                                  <span className="truncate text-[13px] font-medium text-ink">
                                    {entry.itemName}
                                  </span>
                                  {firstSource?.foundInRaid && (
                                    <span className="shrink-0 rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger">
                                      FiR
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted">
                                  {firstSource
                                    ? `${firstSource.taskName}${firstSource.count ? ` ×${firstSource.count}` : ''}`
                                    : text(
                                        lang,
                                        '対象タスクなし（直接購入・物々交換など）',
                                        'No task source (purchase, barter, or other route)',
                                      )}
                                  {entry.sources.length > 1 && ` +${entry.sources.length - 1}`}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteItem(entry.itemId)}
                              aria-pressed={favorite}
                              aria-label={
                                favorite
                                  ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                                  : text(lang, 'お気に入りに追加', 'Add to favorites')
                              }
                              className="flex w-8 shrink-0 items-center justify-center border-l border-line/70 text-muted transition-colors hover:text-amber"
                            >
                              <Star
                                className={classNames(
                                  'h-3.5 w-3.5',
                                  favorite && 'fill-amber text-amber',
                                )}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {target && (
        <div className="panel overflow-hidden border-amber/30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber/20 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Route className="h-4 w-4 shrink-0 text-amber" />
              <span className="text-xs font-medium text-amber-soft">
                {text(lang, '最短達成ルート', 'Shortest route')}
              </span>
              <span className="truncate text-[13px] font-medium text-ink">{target.label}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>
                {route
                  ? text(lang, `残り ${route.incompleteCount} タスク`, `${route.incompleteCount} tasks left`)
                  : text(lang, 'ルートなし', 'No route')}
              </span>
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="text-muted transition-colors hover:text-ink"
                aria-label={text(lang, 'ルートを閉じる', 'Clear route')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {target.taskIds.length === 0 ? (
            <div className="flex items-start gap-2 px-3.5 py-3 text-xs leading-relaxed text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
              {text(
                lang,
                'この優先キーワードに一致する解放報酬が現在のデータにありません。同期後に再検索してください。',
                'No live unlock reward matches this priority keyword yet. Re-run a sync and search again.',
              )}
            </div>
          ) : !route || route.steps.length === 0 ? (
            <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-ok">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {text(lang, '前提タスクはすべて完了しています。', 'All prerequisites are already completed.')}
            </div>
          ) : (
            <div className="flex items-stretch gap-1.5 overflow-x-auto p-2.5">
              {route.steps.map((step, stepIndex) => {
                const stepStatus = step.completed
                  ? 'completed'
                  : stepIndex === 0
                    ? 'ready'
                    : 'locked';
                const stepReady = stepStatus === 'ready';
                return (
                  <div key={step.taskId} className="flex shrink-0 items-stretch gap-1.5">
                    <div
                      className={classNames(
                        'flex min-w-[180px] max-w-[240px] items-stretch rounded-md border',
                        stepStatus === 'completed'
                          ? 'border-ok/40 bg-ok/[0.06]'
                          : stepReady
                            ? 'border-amber/45 bg-amber/[0.06]'
                            : 'border-locked/50 bg-locked/[0.06]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onFocusTask(step.taskId)}
                        className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-panel2/60"
                        title={text(lang, '中央パネルで開く', 'Open in task detail')}
                      >
                        <span
                          className={classNames(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-medium',
                            stepStatus === 'completed'
                              ? 'bg-ok/20 text-ok'
                              : stepReady
                                ? 'bg-amber/20 text-amber-soft'
                                : 'bg-locked/25 text-muted',
                          )}
                        >
                          {step.order !== null ? step.order : '✓'}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-ink">
                            {step.name}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {step.traderName}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleTask(step.taskId)}
                        aria-label={
                          step.completed
                            ? text(lang, '完了を取り消す', 'Mark incomplete')
                            : text(lang, '完了済みにする', 'Mark completed')
                        }
                        className={classNames(
                          'flex w-8 shrink-0 items-center justify-center border-l transition-colors',
                          stepStatus === 'completed'
                            ? 'border-ok/30 text-ok hover:bg-ok/10'
                            : stepReady
                              ? 'border-amber/30 text-amber hover:bg-amber/10'
                              : 'border-locked/30 text-muted hover:bg-locked/10',
                        )}
                      >
                        {step.completed ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {stepIndex < route.steps.length - 1 && (
                      <ChevronRight
                        className="h-4 w-4 shrink-0 self-center text-muted/60"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

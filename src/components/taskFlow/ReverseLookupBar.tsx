import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Info,
  Lock,
  Route,
  Search,
  Star,
  Target,
  X,
} from 'lucide-react';
import type { Lang, TaskNode } from '../../types/tarkov';
import type { PrerequisiteRoute, TaskGraph } from '../../services/taskGraphService';
import {
  buildRequiredItemIndex,
  buildUnlockIndex,
  computePrerequisiteRoute,
  getTaskStatus,
  searchRequiredItems,
  searchTasks,
  searchUnlockEntries,
} from '../../services/taskGraphService';
import { PRIORITY_ITEMS, priorityLabel } from '../../data/priorityItems';
import { classNames, text } from '../../utils/format';
import { ItemIcon } from '../common/ItemIcon';

type LookupMode = 'unlock' | 'required' | 'task';

interface TargetSelection {
  key: string;
  kind: LookupMode;
  label: string;
  taskIds: string[];
}

interface ReverseLookupBarProps {
  tasks: TaskNode[];
  graph: TaskGraph;
  lang: Lang;
  completedSet: ReadonlySet<string>;
  favoriteItemSet: ReadonlySet<string>;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleFavoriteItem: (itemId: string) => void;
}

const MODE_LABELS: Record<LookupMode, { ja: string; en: string; placeholderJa: string; placeholderEn: string }> = {
  unlock: {
    ja: '解放アイテム',
    en: 'UNLOCK ITEMS',
    placeholderJa: '例: 弾薬ケース / M856A1 / 弾薬',
    placeholderEn: 'e.g. ammunition case / M856A1 / ammo',
  },
  required: {
    ja: '要求アイテム',
    en: 'REQUIRED ITEMS',
    placeholderJa: '例: セキュアフラッシュドライブ / ハンドガード',
    placeholderEn: 'e.g. secure flash drive / handguard',
  },
  task: {
    ja: 'タスク検索',
    en: 'TASK SEARCH',
    placeholderJa: 'タスク名・トレーダー・マップ',
    placeholderEn: 'task name / trader / map',
  },
};

function displayEntryName(itemName: string, priorityId: string | undefined, lang: Lang): string {
  if (!priorityId) return itemName;
  const priority = PRIORITY_ITEMS.find((item) => item.id === priorityId);
  return priority ? priorityLabel(priority, lang) : itemName;
}

export function ReverseLookupBar({
  tasks,
  graph,
  lang,
  completedSet,
  favoriteItemSet,
  onFocusTask,
  onToggleTask,
  onToggleFavoriteItem,
}: ReverseLookupBarProps) {
  const [mode, setMode] = useState<LookupMode>('unlock');
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<TargetSelection | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const unlockIndex = useMemo(() => buildUnlockIndex(tasks), [tasks]);
  const requiredIndex = useMemo(() => buildRequiredItemIndex(tasks), [tasks]);

  const unlockResults = useMemo(() => {
    const filtered = searchUnlockEntries(unlockIndex, query).filter(
      (entry) => !favoritesOnly || (entry.itemId !== null && favoriteItemSet.has(entry.itemId)),
    );
    return filtered.slice(0, 12);
  }, [unlockIndex, query, favoritesOnly, favoriteItemSet]);
  const requiredResults = useMemo(() => {
    const filtered = searchRequiredItems(requiredIndex, query).filter(
      (entry) => !favoritesOnly || favoriteItemSet.has(entry.itemId),
    );
    return filtered.slice(0, 12);
  }, [requiredIndex, query, favoritesOnly, favoriteItemSet]);
  const taskResults = useMemo(
    () => searchTasks(tasks, query, lang).slice(0, 12),
    [tasks, query, lang],
  );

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

  const selectTarget = (selection: Omit<TargetSelection, 'taskIds'> & { taskIds: string[] }) => {
    setTarget(selection);
    if (selection.taskIds.length === 0) return;
    const routes = selection.taskIds
      .map((taskId) => computePrerequisiteRoute(graph, taskId, completedSet))
      .sort((a, b) => a.incompleteCount - b.incompleteCount);
    if (routes[0]) onFocusTask(routes[0].targetId);
  };

  const resultCount =
    mode === 'unlock'
      ? unlockResults.length
      : mode === 'required'
        ? requiredResults.length
        : taskResults.length;

  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-2">
          <Route className="h-3.5 w-3.5 text-amber" />
          <span className="kicker text-ink/80">{text(lang, '逆算検索', 'REVERSE LOOKUP')}</span>
          <span className="hidden font-mono text-[10px] text-muted/60 sm:inline">
            {text(lang, '目標から前提ルートを逆算', 'Trace prerequisites backwards from a target')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {mode !== 'task' && (
            <button
              type="button"
              onClick={() => setFavoritesOnly((current) => !current)}
              aria-pressed={favoritesOnly}
              className={classNames(
                'inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] tracking-wider transition-colors',
                favoritesOnly
                  ? 'border-amber/50 bg-amber/10 text-amber-soft'
                  : 'border-line text-muted hover:text-ink',
              )}
              title={
                favoritesOnly
                  ? text(lang, 'お気に入り指定を解除', 'Show all items')
                  : text(lang, 'お気に入りのみ表示', 'Show favorites only')
              }
            >
              <Star className={classNames('h-2.5 w-2.5', favoritesOnly && 'fill-amber')} />
              {text(lang, 'お気に入り', 'FAVORITES')}
            </button>
          )}
          <span className="font-mono text-[10px] text-muted/60">
            {resultCount} {text(lang, '件', 'RESULTS')}
          </span>
        </div>
      </div>

      <div className="space-y-3 p-3">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <div className="flex shrink-0 overflow-x-auto rounded-sm border border-line scrollbar-none">
            {(Object.keys(MODE_LABELS) as LookupMode[]).map((key) => {
              const active = mode === key;
              const label = MODE_LABELS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={active}
                  className={classNames(
                    'border-r border-line px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider transition-colors last:border-r-0',
                    active
                      ? 'bg-amber/10 text-amber-soft'
                      : 'bg-panel2/40 text-muted hover:bg-panel2 hover:text-ink',
                  )}
                >
                  {label[lang === 'ja' ? 'ja' : 'en']}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted/60" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={text(
                lang,
                MODE_LABELS[mode].placeholderJa,
                MODE_LABELS[mode].placeholderEn,
              )}
              className="input py-2 pl-8 pr-8 text-xs"
              aria-label={text(lang, '逆算検索', 'Reverse lookup search')}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={text(lang, '入力をクリア', 'Clear search')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid max-h-52 gap-1.5 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-3">
          {mode === 'unlock' &&
            unlockResults.map((entry) => {
              const selected = target?.key === `unlock:${entry.key}`;
              const name = displayEntryName(entry.itemName, entry.priority?.id, lang);
              const firstSource = entry.sources[0];
              const itemId = entry.itemId;
              const favorite = itemId ? favoriteItemSet.has(itemId) : false;
              return (
                <div
                  key={entry.key}
                  className={classNames(
                    'group flex items-stretch border transition-colors',
                    selected
                      ? 'border-amber/60 bg-amber/10'
                      : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectTarget({
                        key: `unlock:${entry.key}`,
                        kind: 'unlock',
                        label: name,
                        taskIds: entry.sources.map((source) => source.taskId),
                      })
                    }
                    className="flex min-w-0 flex-1 items-start gap-2 px-2.5 py-2 text-left"
                  >
                    <ItemIcon
                      itemId={itemId}
                      iconLink={entry.iconLink}
                      gridImageLink={entry.gridImageLink}
                      name={entry.itemName}
                      categories={entry.categories}
                      size="sm"
                      className="mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        {entry.priority && <Star className="h-2.5 w-2.5 shrink-0 text-amber" />}
                        <span className="truncate text-xs font-medium text-ink">{name}</span>
                        <span className="shrink-0 font-mono text-[9px] text-muted/50">
                          {entry.shortName}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-wide text-muted/70">
                        {firstSource
                          ? `${firstSource.taskName} · ${firstSource.traderName} LL${firstSource.level}`
                          : text(
                              lang,
                              '対象タスクなし（直接購入・物々交換・別入手経路）',
                              'No task source (purchase, barter, or other route)',
                            )}
                        {entry.sources.length > 1 && ` +${entry.sources.length - 1}`}
                      </span>
                    </span>
                    <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0 text-muted/40 group-hover:text-amber" />
                  </button>
                  {itemId && (
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteItem(itemId)}
                      aria-pressed={favorite}
                      aria-label={
                        favorite
                          ? text(lang, 'お気に入りから外す', 'Remove from favorites')
                          : text(lang, 'お気に入りに追加', 'Add to favorites')
                      }
                      className="flex w-7 shrink-0 items-center justify-center border-l border-line/70 text-muted/50 transition-colors hover:text-amber"
                    >
                      <Star className={classNames('h-3 w-3', favorite && 'fill-amber text-amber')} />
                    </button>
                  )}
                </div>
              );
            })}

          {mode === 'required' &&
            requiredResults.map((entry) => {
              const selected = target?.key === `required:${entry.key}`;
              const name = displayEntryName(entry.itemName, entry.priority?.id, lang);
              const firstSource = entry.sources[0];
              const favorite = favoriteItemSet.has(entry.itemId);
              return (
                <div
                  key={entry.key}
                  className={classNames(
                    'group flex items-stretch border transition-colors',
                    selected
                      ? 'border-amber/60 bg-amber/10'
                      : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectTarget({
                        key: `required:${entry.key}`,
                        kind: 'required',
                        label: name,
                        taskIds: entry.sources.map((source) => source.taskId),
                      })
                    }
                    className="flex min-w-0 flex-1 items-start gap-2 px-2.5 py-2 text-left"
                  >
                    <ItemIcon
                      itemId={entry.itemId}
                      iconLink={entry.iconLink}
                      gridImageLink={entry.gridImageLink}
                      name={entry.itemName}
                      categories={entry.categories}
                      size="sm"
                      className="mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        {entry.priority && <Star className="h-2.5 w-2.5 shrink-0 text-amber" />}
                        <span className="truncate text-xs font-medium text-ink">{name}</span>
                        {firstSource?.foundInRaid && (
                          <span className="chip border-danger/40 bg-danger/10 text-danger">FiR</span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-wide text-muted/70">
                        {firstSource
                          ? `${firstSource.taskName}${firstSource.count ? ` ×${firstSource.count}` : ''}`
                          : text(
                              lang,
                              '対象タスクなし（直接購入・物々交換・別入手経路）',
                              'No task source (purchase, barter, or other route)',
                            )}
                        {entry.sources.length > 1 && ` +${entry.sources.length - 1}`}
                      </span>
                    </span>
                    <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0 text-muted/40 group-hover:text-amber" />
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
                    className="flex w-7 shrink-0 items-center justify-center border-l border-line/70 text-muted/50 transition-colors hover:text-amber"
                  >
                    <Star className={classNames('h-3 w-3', favorite && 'fill-amber text-amber')} />
                  </button>
                </div>
              );
            })}

          {mode === 'task' &&
            taskResults.map(({ task, matchedOn }) => {
              const selected = target?.key === `task:${task.id}`;
              const taskStatus = getTaskStatus(graph, task, completedSet);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() =>
                    selectTarget({
                      key: `task:${task.id}`,
                      kind: 'task',
                      label: task.name,
                      taskIds: [task.id],
                    })
                  }
                  className={classNames(
                    'group flex items-start gap-2 border px-2.5 py-2 text-left transition-colors',
                    selected
                      ? 'border-amber/60 bg-amber/10'
                      : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                  )}
                >
                  <span
                    className={classNames(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border',
                      taskStatus === 'completed'
                        ? 'status-completed'
                        : taskStatus === 'ready'
                          ? 'status-ready'
                          : 'status-locked',
                    )}
                  >
                    {taskStatus === 'completed' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : taskStatus === 'ready' ? (
                      <Target className="h-3 w-3" />
                    ) : (
                      <Lock className="h-3 w-3" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-ink">{task.name}</span>
                    <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-wide text-muted/70">
                      {task.trader?.name ?? '—'} · {task.map?.name ?? 'ANY'} · L{task.minPlayerLevel}
                      {matchedOn !== 'name' && ` · ${matchedOn}`}
                    </span>
                  </span>
                  <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0 text-muted/40 group-hover:text-amber" />
                </button>
              );
            })}

          {resultCount === 0 && (
            <div className="col-span-full flex items-center gap-2 border border-dashed border-line px-3 py-4 text-xs text-muted">
              <Info className="h-3.5 w-3.5 shrink-0" />
              {favoritesOnly
                ? text(
                    lang,
                    'お気に入りに一致するアイテムがありません。結果の★から追加できます。',
                    'No favorite items match. Add one with the ★ button on a result.',
                  )
                : text(
                    lang,
                    '一致するデータがありません。別のキーワードを試すか、Syncで最新データを取得してください。',
                    'No matching data. Try another keyword or run a sync to refresh the dataset.',
                  )}
            </div>
          )}
        </div>

        {target && (
          <div className="border border-amber/30 bg-amber/[0.04]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber/20 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <Route className="h-3.5 w-3.5 shrink-0 text-amber" />
                <span className="kicker text-amber-soft">
                  {text(lang, '最短達成ルート', 'SHORTEST PREREQUISITE ROUTE')}
                </span>
                <span className="truncate text-xs text-ink">{target.label}</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10px] text-muted">
                <span>
                  {route
                    ? text(lang, `残り ${route.incompleteCount} タスク`, `${route.incompleteCount} TASKS LEFT`)
                    : text(lang, 'ルートなし', 'NO ROUTE')}
                </span>
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="text-muted hover:text-ink"
                  aria-label={text(lang, 'ルートを閉じる', 'Clear route')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {target.taskIds.length === 0 ? (
              <div className="flex items-start gap-2 px-3 py-3 text-xs leading-relaxed text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
                {text(
                  lang,
                  'この優先キーワードに一致する解放報酬が現在のデータにありません。Sync後に再検索してください。',
                  'No live unlock reward matches this priority keyword yet. Re-run a sync and search again.',
                )}
              </div>
            ) : !route || route.steps.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-ok">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {text(lang, '前提タスクはすべて完了しています。', 'All prerequisites are already completed.')}
              </div>
            ) : (
              <div className="flex gap-1.5 overflow-x-auto p-2">
                {route.steps.map((step, stepIndex) => {
                  const stepStatus = step.completed
                    ? 'completed'
                    : stepIndex === 0
                      ? 'ready'
                      : 'locked';
                  const stepReady = stepStatus === 'ready';
                  return (
                  <div
                    key={step.taskId}
                    className={classNames(
                      'flex min-w-[180px] max-w-[240px] shrink-0 items-stretch border',
                      stepStatus === 'completed'
                        ? 'border-ok/35 bg-ok/[0.05]'
                        : stepReady
                          ? 'border-amber/45 bg-amber/[0.06]'
                          : 'border-locked/40 bg-locked/[0.05]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onFocusTask(step.taskId)}
                      className="flex min-w-0 flex-1 items-start gap-2 px-2 py-1.5 text-left hover:bg-panel2"
                      title={text(lang, '中央パネルで開く', 'Open in active node')}
                    >
                      <span
                        className={classNames(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-[9px]',
                          stepStatus === 'completed'
                            ? 'bg-ok/20 text-ok'
                            : stepReady
                              ? 'bg-amber/20 text-amber-soft'
                              : 'bg-locked/20 text-muted',
                        )}
                      >
                        {step.order !== null ? String(step.order).padStart(2, '0') : '✓'}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-medium text-ink">{step.name}</span>
                        <span className="block truncate font-mono text-[9px] uppercase tracking-wide text-muted/60">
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
                      {step.completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

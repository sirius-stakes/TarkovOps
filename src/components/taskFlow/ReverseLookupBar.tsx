import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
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
    en: 'Unlock items',
    placeholderJa: '例: Ammunition case / M856A1 / ammo',
    placeholderEn: 'e.g. Ammunition case / M856A1 / ammo',
  },
  required: {
    ja: '要求アイテム',
    en: 'Required items',
    placeholderJa: '例: Secure Flash drive / handguard',
    placeholderEn: 'e.g. Secure Flash drive / handguard',
  },
  task: {
    ja: 'タスク名',
    en: 'Task name',
    placeholderJa: 'タスク名・トレーダー・マップ',
    placeholderEn: 'task name / trader / map',
  },
};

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

  const showResults = query.trim().length > 0 || (mode !== 'task' && favoritesOnly);

  return (
    <section className="panel">
      <div className="space-y-3 p-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-panel2 text-amber">
              <Route className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">
                {text(lang, '逆算検索', 'Reverse lookup')}
              </div>
              <div className="hidden text-xs text-muted md:block">
                {text(lang, '目標から前提ルートを逆算', 'Trace prerequisites from a target')}
              </div>
            </div>
          </div>

          <div
            className="flex shrink-0 overflow-x-auto rounded-md border border-line bg-panel2/40 p-1 scrollbar-none"
            role="group"
            aria-label={text(lang, '検索対象', 'Lookup mode')}
          >
            {(Object.keys(MODE_LABELS) as LookupMode[]).map((key) => {
              const active = mode === key;
              const label = MODE_LABELS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMode(key);
                    if (key === 'task') setFavoritesOnly(false);
                  }}
                  aria-pressed={active}
                  className={classNames(
                    'whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-panel2 text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {label[lang === 'ja' ? 'ja' : 'en']}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={text(
                lang,
                MODE_LABELS[mode].placeholderJa,
                MODE_LABELS[mode].placeholderEn,
              )}
              className="input h-10 py-2 pl-9 pr-9 text-sm"
              aria-label={text(lang, '逆算検索', 'Reverse lookup search')}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={text(lang, '入力をクリア', 'Clear search')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {mode !== 'task' && (
            <button
              type="button"
              onClick={() => setFavoritesOnly((current) => !current)}
              aria-pressed={favoritesOnly}
              className={classNames(
                'btn h-10 shrink-0 px-3 py-0 text-xs',
                favoritesOnly && 'border-amber/50 bg-amber/15 text-amber-soft',
              )}
              title={
                favoritesOnly
                  ? text(lang, 'お気に入り指定を解除', 'Show all items')
                  : text(lang, 'お気に入りのみ表示', 'Show favorites only')
              }
            >
              <Star className={classNames('h-3.5 w-3.5', favoritesOnly && 'fill-amber')} />
              {text(lang, 'お気に入り', 'Favorites')}
            </button>
          )}
        </div>

        {showResults ? (
          <div className="border-t border-line pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs text-muted">
                {text(lang, '検索結果', 'Results')}
              </span>
              <span className="font-mono text-xs text-muted">
                {resultCount} {text(lang, '件', '')}
              </span>
            </div>
            <div className="grid max-h-64 gap-1.5 overflow-y-auto pr-0.5 md:grid-cols-2 xl:grid-cols-3">
              {mode === 'unlock' &&
                unlockResults.map((entry) => {
                  const selected = target?.key === `unlock:${entry.key}`;
                  const name = entry.itemName;
                  const firstSource = entry.sources[0];
                  const itemId = entry.itemId;
                  const favorite = itemId ? favoriteItemSet.has(itemId) : false;
                  return (
                    <div
                      key={entry.key}
                      className={classNames(
                        'group flex items-stretch rounded-md border transition-colors',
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
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                      >
                        <ItemIcon
                          itemId={itemId}
                          iconLink={entry.iconLink}
                          gridImageLink={entry.gridImageLink}
                          name={entry.itemName}
                          categories={entry.categories}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            {entry.priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
                            <span className="truncate text-[13px] font-medium text-ink">{name}</span>
                            <span className="shrink-0 text-xs text-muted">{entry.shortName}</span>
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
                          className="flex w-8 shrink-0 items-center justify-center border-l border-line/70 text-muted/70 transition-colors hover:text-amber"
                        >
                          <Star className={classNames('h-3.5 w-3.5', favorite && 'fill-amber text-amber')} />
                        </button>
                      )}
                    </div>
                  );
                })}

              {mode === 'required' &&
                requiredResults.map((entry) => {
                  const selected = target?.key === `required:${entry.key}`;
                  const name = entry.itemName;
                  const firstSource = entry.sources[0];
                  const favorite = favoriteItemSet.has(entry.itemId);
                  return (
                    <div
                      key={entry.key}
                      className={classNames(
                        'group flex items-stretch rounded-md border transition-colors',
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
                            {entry.priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
                            <span className="truncate text-[13px] font-medium text-ink">{name}</span>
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
                        className="flex w-8 shrink-0 items-center justify-center border-l border-line/70 text-muted/70 transition-colors hover:text-amber"
                      >
                        <Star className={classNames('h-3.5 w-3.5', favorite && 'fill-amber text-amber')} />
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
                        'group flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors',
                        selected
                          ? 'border-amber/60 bg-amber/10'
                          : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
                      )}
                    >
                      <span
                        className={classNames(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded border',
                          taskStatus === 'completed'
                            ? 'status-completed'
                            : taskStatus === 'ready'
                              ? 'status-ready'
                              : 'status-locked',
                        )}
                      >
                        {taskStatus === 'completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : taskStatus === 'ready' ? (
                          <Target className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">{task.name}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {task.trader?.name ?? '—'} · {task.map?.name ?? text(lang, '全マップ', 'Any map')} · Lv.{task.minPlayerLevel}
                          {matchedOn !== 'name' && ` · ${matchedOn}`}
                        </span>
                      </span>
                    </button>
                  );
                })}

              {resultCount === 0 && (
                <div className="col-span-full flex items-center gap-2 rounded-md border border-dashed border-line px-3 py-5 text-xs text-muted">
                  <Info className="h-4 w-4 shrink-0" />
                  {favoritesOnly
                    ? text(
                        lang,
                        'お気に入りに一致するアイテムがありません。結果の星から追加できます。',
                        'No favorite items match. Add one with the star on a result.',
                      )
                    : text(
                        lang,
                        '一致するデータがありません。別のキーワードを試すか、同期で最新データを取得してください。',
                        'No matching data. Try another keyword or run a sync to refresh the dataset.',
                      )}
                </div>
              )}
            </div>
          </div>
        ) : (
          !target && (
            <div className="border-t border-line pt-2.5 text-xs text-muted">
              {mode === 'unlock'
                ? text(
                    lang,
                    '解放アイテム名を入力すると、そのアイテムを解放するタスクと前提ルートを逆算できます。',
                    'Search an unlock item to trace the task that unlocks it and its prerequisite route.',
                  )
                : mode === 'required'
                  ? text(
                      lang,
                      '要求アイテム名を入力すると、そのアイテムを要求するタスクと前提ルートを逆算できます。',
                      'Search a required item to find the tasks that need it and trace their prerequisite route.',
                    )
                  : text(
                      lang,
                      'タスク名を入力すると、そのタスクの前提ルートを逆算できます。',
                      'Search a task name to trace its prerequisite route.',
                    )}
            </div>
          )
        )}

        {target && (
          <div className="overflow-hidden rounded-lg border border-amber/30 bg-amber/[0.04]">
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
                            <span className="block truncate text-xs font-medium text-ink">{step.name}</span>
                            <span className="block truncate text-xs text-muted">{step.traderName}</span>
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
                          {step.completed ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                        </button>
                      </div>
                      {stepIndex < route.steps.length - 1 && (
                        <ChevronRight className="h-4 w-4 shrink-0 self-center text-muted/60" aria-hidden="true" />
                      )}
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

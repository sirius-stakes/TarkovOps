import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Columns3,
  GitBranch,
  Layers,
  Route,
  Star,
  Target,
  Unlock,
} from 'lucide-react';
import type {
  BarterOfferModel,
  Lang,
  TaskDataset,
  TaskNode,
  TaskStatus,
} from '../../types/tarkov';
import {
  buildTaskGraph,
  computeTaskStats,
  findDownstreamPriorityItems,
  getTaskStatus,
  pickDefaultTask,
} from '../../services/taskGraphService';
import { matchPriorityItemRef } from '../../data/priorityItems';
import { classNames, text } from '../../utils/format';
import { ReverseLookupBar } from './ReverseLookupBar';
import { TaskCard, TaskListRow } from './TaskCard';
import { TaskFilterBar, type TaskFilter } from './TaskFilterBar';
import { TaskRoadmapView } from './TaskRoadmapView';

type FlowView = 'columns' | 'roadmap';

interface TaskFlowViewProps {
  dataset: TaskDataset;
  lang: Lang;
  completedSet: ReadonlySet<string>;
  favoriteTaskSet: ReadonlySet<string>;
  favoriteItemSet: ReadonlySet<string>;
  onToggleTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
  onToggleFavoriteItem: (itemId: string) => void;
}

function hasPriorityUnlock(task: TaskNode): boolean {
  return task.unlocks.some(
    (unlock) => matchPriorityItemRef(unlock.itemId, unlock.itemName) !== null,
  );
}

export function TaskFlowView({
  dataset,
  lang,
  completedSet,
  favoriteTaskSet,
  favoriteItemSet,
  onToggleTask,
  onToggleFavoriteTask,
  onToggleFavoriteItem,
}: TaskFlowViewProps) {
  const graph = useMemo(() => buildTaskGraph(dataset.tasks), [dataset.tasks]);
  const stats = useMemo(() => computeTaskStats(graph, completedSet), [graph, completedSet]);
  const defaultTask = useMemo(() => pickDefaultTask(graph, completedSet), [graph, completedSet]);

  const itemsById = useMemo(
    () => new Map(dataset.items.map((item) => [item.id, item])),
    [dataset.items],
  );
  const bartersByOfferedId = useMemo(() => {
    const map = new Map<string, BarterOfferModel[]>();
    for (const barter of dataset.barters) {
      const list = map.get(barter.offeredItemId) ?? [];
      list.push(barter);
      map.set(barter.offeredItemId, list);
    }
    return map;
  }, [dataset.barters]);

  const [flowView, setFlowView] = useState<FlowView>('columns');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [focusId, setFocusId] = useState<string | null>(null);
  const effectiveFocusId =
    focusId && graph.byId.has(focusId) ? focusId : (defaultTask?.id ?? null);
  const focusTask = effectiveFocusId ? (graph.byId.get(effectiveFocusId) ?? null) : null;
  const focusStatus: TaskStatus = focusTask
    ? getTaskStatus(graph, focusTask, completedSet)
    : 'locked';

  const counts = useMemo<Record<TaskFilter, number>>(
    () => ({
      all: graph.tasks.length,
      incomplete: graph.tasks.length - stats.completed,
      completed: stats.completed,
      favorites: graph.tasks.filter((task) => favoriteTaskSet.has(task.id)).length,
    }),
    [graph.tasks, stats.completed, favoriteTaskSet],
  );

  const filteredTasks = useMemo(() => {
    switch (filter) {
      case 'incomplete':
        return graph.tasks.filter((task) => !completedSet.has(task.id));
      case 'completed':
        return graph.tasks.filter((task) => completedSet.has(task.id));
      case 'favorites':
        return graph.tasks.filter((task) => favoriteTaskSet.has(task.id));
      default:
        return graph.tasks;
    }
  }, [graph.tasks, filter, completedSet, favoriteTaskSet]);

  const prerequisites = useMemo(() => {
    if (!focusTask) return [];
    const rows = focusTask.requirements.map((requirement) => ({
      requirement,
      task: graph.byId.get(requirement.taskId) ?? null,
    }));
    rows.sort((a, b) => {
      const aDone = completedSet.has(a.requirement.taskId);
      const bDone = completedSet.has(b.requirement.taskId);
      if (aDone !== bDone) return aDone ? 1 : -1;
      return a.requirement.taskName.localeCompare(b.requirement.taskName);
    });
    return rows;
  }, [focusTask, graph, completedSet]);

  const unlocks = useMemo(() => {
    if (!focusTask) return [];
    return (graph.unlocks.get(focusTask.id) ?? [])
      .map((id) => graph.byId.get(id))
      .filter((task): task is TaskNode => task !== undefined)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [focusTask, graph]);

  const downstreamPriority = useMemo(
    () => (focusTask ? findDownstreamPriorityItems(graph, focusTask.id, 3) : []),
    [focusTask, graph],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker text-amber/80">{text(lang, '[01] タスクフロー', '[01] TASK FLOW')}</div>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-wide sm:text-3xl">
            {text(lang, 'タスク依存関係', 'TASK DEPENDENCY FLOW')}
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            {text(
              lang,
              '解放アイテム・要求アイテム・タスク名から前提ルートを逆算。完了状態を記録しながら次の一手を特定します。',
              'Reverse-trace prerequisite routes from unlock rewards, required items, or task names. Track completion and identify the next move.',
            )}
          </p>
        </div>
        <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
          <div className="grid grid-cols-3 gap-1.5">
            <div className="border border-line bg-panel px-2.5 py-1.5">
              <div className="kicker">{text(lang, '全タスク', 'TOTAL')}</div>
              <div className="font-mono text-sm text-ink">{stats.total}</div>
            </div>
            <div className="border border-ok/30 bg-ok/[0.06] px-2.5 py-1.5">
              <div className="kicker">{text(lang, '完了', 'DONE')}</div>
              <div className="font-mono text-sm text-ok">{stats.completed}</div>
            </div>
            <div className="border border-amber/30 bg-amber/[0.06] px-2.5 py-1.5">
              <div className="kicker">{text(lang, '受注可能', 'READY')}</div>
              <div className="font-mono text-sm text-amber-soft">{stats.availableNow}</div>
            </div>
          </div>

          <div
            className="flex overflow-hidden border border-line bg-panel"
            role="group"
            aria-label={text(lang, '表示切替', 'View switcher')}
          >
            <button
              type="button"
              onClick={() => setFlowView('columns')}
              aria-pressed={flowView === 'columns'}
              className={classNames(
                'inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1 font-mono text-[10px] tracking-wider transition-colors',
                flowView === 'columns'
                  ? 'border-amber bg-amber/15 text-amber-soft'
                  : 'border-transparent text-muted hover:bg-panel2 hover:text-ink',
              )}
            >
              <Columns3 className="h-3 w-3" />
              {text(lang, '3列ビュー', '3-COLUMN')}
            </button>
            <button
              type="button"
              onClick={() => setFlowView('roadmap')}
              aria-pressed={flowView === 'roadmap'}
              className={classNames(
                'inline-flex items-center gap-1.5 border-b-2 border-l border-l-line px-2.5 py-1 font-mono text-[10px] tracking-wider transition-colors',
                flowView === 'roadmap'
                  ? 'border-b-amber bg-amber/15 text-amber-soft'
                  : 'border-b-transparent text-muted hover:bg-panel2 hover:text-ink',
              )}
            >
              <Route className="h-3 w-3" />
              {text(lang, 'ロードマップ', 'ROADMAP')}
            </button>
          </div>
        </div>
      </div>

      <ReverseLookupBar
        tasks={dataset.tasks}
        graph={graph}
        lang={lang}
        completedSet={completedSet}
        favoriteItemSet={favoriteItemSet}
        onFocusTask={setFocusId}
        onToggleTask={onToggleTask}
        onToggleFavoriteItem={onToggleFavoriteItem}
      />

      <TaskFilterBar
        tasks={filteredTasks}
        graph={graph}
        lang={lang}
        filter={filter}
        counts={counts}
        completedSet={completedSet}
        favoriteTaskSet={favoriteTaskSet}
        onFilterChange={setFilter}
        onFocusTask={setFocusId}
        onToggleFavoriteTask={onToggleFavoriteTask}
      />

      {flowView === 'columns' ? (
        <div className="grid gap-3 xl:grid-cols-[300px_minmax(0,1fr)_320px]">
          {/* PREREQUISITES */}
          <aside className="panel order-2 self-start xl:order-1">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <div className="flex items-center gap-2">
                <GitBranch className="h-3.5 w-3.5 text-amber" />
                <span className="kicker text-ink/80">{text(lang, '前提タスク', 'PREREQUISITES')}</span>
              </div>
              <span className="font-mono text-[10px] text-muted">{prerequisites.length}</span>
            </div>
            <div className="space-y-1.5 p-2">
              {prerequisites.length === 0 ? (
                <div className="border border-dashed border-line px-2.5 py-4 text-center text-xs text-muted">
                  {text(lang, '前提タスクなし（起点タスク）', 'No prerequisites (entry task)')}
                </div>
              ) : (
                prerequisites.map(({ requirement, task }) =>
                  task ? (
                    <TaskListRow
                      key={requirement.taskId}
                      task={task}
                      lang={lang}
                      status={getTaskStatus(graph, task, completedSet)}
                      priority={hasPriorityUnlock(task)}
                      favorite={favoriteTaskSet.has(task.id)}
                      onSelect={() => setFocusId(task.id)}
                    />
                  ) : (
                    <div
                      key={requirement.taskId}
                      className="flex items-center gap-2 border border-dashed border-line px-2.5 py-2 text-xs text-muted/60"
                      title={requirement.taskId}
                    >
                      <Circle className="h-2.5 w-2.5" />
                      <span className="truncate">{requirement.taskName}</span>
                    </div>
                  ),
                )
              )}
            </div>
            <div className="border-t border-line px-3 py-2 font-mono text-[9px] uppercase tracking-wider text-muted/50">
              {text(lang, 'クリックで中央へ', 'CLICK TO FOCUS NODE')}
            </div>
          </aside>

          {/* ACTIVE NODE */}
          <div className="order-1 min-w-0 xl:order-2">
            {focusTask ? (
              <TaskCard
                task={focusTask}
                lang={lang}
                status={focusStatus}
                favorite={favoriteTaskSet.has(focusTask.id)}
                favoriteItemSet={favoriteItemSet}
                itemsById={itemsById}
                bartersByOfferedId={bartersByOfferedId}
                onToggle={() => onToggleTask(focusTask.id)}
                onToggleFavorite={() => onToggleFavoriteTask(focusTask.id)}
                onToggleFavoriteItem={onToggleFavoriteItem}
              />
            ) : (
              <div className="panel flex min-h-[280px] flex-col items-center justify-center gap-2 p-6 text-center">
                <Target className="h-6 w-6 text-muted/40" />
                <p className="text-sm text-muted">
                  {text(lang, '表示できるタスクがありません。', 'No task available to display.')}
                </p>
              </div>
            )}
            {focusTask && (
              <div className="mt-2 flex items-center justify-between gap-2 border border-line bg-panel/60 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted/60">
                <span className="flex min-w-0 items-center gap-1">
                  <Layers className="h-3 w-3 shrink-0" />
                  <span className="truncate">{focusTask.id}</span>
                </span>
                <span className="shrink-0">
                  {text(lang, `${focusTask.requirements.length} 前提 / ${focusTask.unlocks.length} 解放`, `${focusTask.requirements.length} PRE / ${focusTask.unlocks.length} UNLOCK`)}
                </span>
              </div>
            )}
          </div>

          {/* UNLOCKS */}
          <aside className="panel order-3 self-start">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <div className="flex items-center gap-2">
                <Unlock className="h-3.5 w-3.5 text-ok" />
                <span className="kicker text-ink/80">{text(lang, '解放されるタスク', 'UNLOCKS')}</span>
              </div>
              <span className="font-mono text-[10px] text-muted">{unlocks.length}</span>
            </div>
            <div className="space-y-1.5 p-2">
              {unlocks.length === 0 ? (
                <div className="border border-dashed border-line px-2.5 py-4 text-center text-xs text-muted">
                  {text(lang, '派生タスクなし（終端タスク）', 'No follow-up tasks (terminal)')}
                </div>
              ) : (
                unlocks.map((task) => (
                  <TaskListRow
                    key={task.id}
                    task={task}
                    lang={lang}
                    status={getTaskStatus(graph, task, completedSet)}
                    priority={hasPriorityUnlock(task)}
                    favorite={favoriteTaskSet.has(task.id)}
                    onSelect={() => setFocusId(task.id)}
                  />
                ))
              )}
            </div>

            {downstreamPriority.length > 0 && (
              <div className="border-t border-line p-2">
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-amber/80">
                  <Star className="h-3 w-3" />
                  {text(lang, '優先シグナル', 'PRIORITY SIGNALS')}
                </div>
                <ul className="space-y-1">
                  {downstreamPriority.map((signal) => (
                    <li
                      key={`${signal.priority.id}-${signal.viaTaskName}`}
                      className="border border-amber/25 bg-amber/5 px-2 py-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-soft">
                        <ArrowRight className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{signal.itemName}</span>
                        <span className="shrink-0 font-mono text-[9px] text-muted/60">
                          {signal.shortName}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[9px] text-muted/70">
                        {text(
                          lang,
                          `${signal.depth}段階先 · ${signal.viaTaskName}`,
                          `${signal.depth} hop(s) · ${signal.viaTaskName}`,
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {focusTask &&
              focusTask.unlocks.some(
                (unlock) => matchPriorityItemRef(unlock.itemId, unlock.itemName),
              ) && (
              <div className="border-t border-line px-3 py-2">
                <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-ok">
                  <CheckCircle2 className="h-3 w-3" />
                  {text(lang, 'このタスクで優先アイテム解放', 'THIS NODE UNLOCKS A PRIORITY ITEM')}
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : focusTask ? (
        <TaskRoadmapView
          graph={graph}
          target={focusTask}
          lang={lang}
          completedSet={completedSet}
          favoriteTaskSet={favoriteTaskSet}
          itemsById={itemsById}
          bartersByOfferedId={bartersByOfferedId}
          activeFilter={filter}
          onFocusTask={setFocusId}
          onToggleTask={onToggleTask}
          onToggleFavoriteTask={onToggleFavoriteTask}
          onOpenDetails={(taskId) => {
            setFocusId(taskId);
            setFlowView('columns');
          }}
        />
      ) : (
        <div className="panel flex min-h-[280px] flex-col items-center justify-center gap-2 p-6 text-center">
          <Target className="h-6 w-6 text-muted/40" />
          <p className="text-sm text-muted">
            {text(lang, '表示できるタスクがありません。', 'No task available to display.')}
          </p>
        </div>
      )}

      <div
        className={classNames(
          'border border-line bg-panel/40 px-3 py-2',
          'font-mono text-[9px] uppercase tracking-wider text-muted/50',
        )}
      >
        {text(
          lang,
          'データ: 静的JSON / json.tarkov.dev / 24時間キャッシュ。完了状態とお気に入りはこの端末にのみ保存されます。',
          'DATA: STATIC JSON / JSON.TARKOV.DEV / 24H CACHE. COMPLETION AND FAVORITES ARE STORED LOCALLY ON THIS DEVICE.',
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Columns3,
  GitBranch,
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
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold tracking-wide sm:text-3xl">
            {text(lang, 'タスクフロー', 'Task Flow')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            {text(
              lang,
              '解放アイテム・要求アイテム・タスク名から前提ルートを逆算し、完了状況とあわせて次の一手を確認できます。',
              'Trace prerequisite routes from unlock rewards, required items, or task names, and pick your next objective.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-4 rounded-lg border border-line bg-panel px-3.5 py-2">
            <div>
              <div className="text-xs text-muted">{text(lang, '全タスク', 'Total')}</div>
              <div className="font-mono text-base font-semibold leading-tight text-ink">{stats.total}</div>
            </div>
            <div className="h-7 w-px bg-line" aria-hidden="true" />
            <div>
              <div className="text-xs text-muted">{text(lang, '完了', 'Done')}</div>
              <div className="font-mono text-base font-semibold leading-tight text-ok">{stats.completed}</div>
            </div>
            <div className="h-7 w-px bg-line" aria-hidden="true" />
            <div>
              <div className="text-xs text-muted">{text(lang, '受注可能', 'Ready')}</div>
              <div className="font-mono text-base font-semibold leading-tight text-amber-soft">{stats.availableNow}</div>
            </div>
          </div>

          <div
            className="flex rounded-md border border-line bg-panel p-1"
            role="group"
            aria-label={text(lang, '表示切替', 'View switcher')}
          >
            <button
              type="button"
              onClick={() => setFlowView('columns')}
              aria-pressed={flowView === 'columns'}
              className={classNames(
                'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors',
                flowView === 'columns'
                  ? 'bg-panel2 text-ink'
                  : 'text-muted hover:text-ink',
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              {text(lang, 'ボード', 'Board')}
            </button>
            <button
              type="button"
              onClick={() => setFlowView('roadmap')}
              aria-pressed={flowView === 'roadmap'}
              className={classNames(
                'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors',
                flowView === 'roadmap'
                  ? 'bg-panel2 text-ink'
                  : 'text-muted hover:text-ink',
              )}
            >
              <Route className="h-3.5 w-3.5" />
              {text(lang, 'ロードマップ', 'Roadmap')}
            </button>
          </div>
        </div>
      </header>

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

      <div className="grid gap-4 xl:grid-cols-[276px_minmax(0,1fr)]">
        <aside className="min-w-0 xl:sticky xl:top-[84px] xl:self-start">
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
        </aside>

        <div className="min-w-0">
          {flowView === 'columns' ? (
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[208px_minmax(0,1fr)_228px] 2xl:grid-cols-[240px_minmax(0,1fr)_272px]">
              {/* Prerequisites */}
              <aside className="panel order-2 self-start xl:order-1">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <GitBranch className="h-4 w-4 text-amber" />
                    {text(lang, '前提タスク', 'Prerequisites')}
                  </div>
                  <span className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs text-muted">
                    {prerequisites.length}
                  </span>
                </div>
                <div className="space-y-1.5 p-2.5">
                  {prerequisites.length === 0 ? (
                    <div className="rounded-md border border-dashed border-line px-3 py-5 text-center text-xs leading-relaxed text-muted">
                      {text(lang, '前提タスクはありません（起点タスク）', 'No prerequisites (entry task)')}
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
                          active={task.id === effectiveFocusId}
                          onSelect={() => setFocusId(task.id)}
                        />
                      ) : (
                        <div
                          key={requirement.taskId}
                          className="flex items-center gap-2 rounded-md border border-dashed border-line px-2.5 py-2 text-xs text-muted"
                          title={requirement.taskId}
                        >
                          <Circle className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{requirement.taskName}</span>
                        </div>
                      ),
                    )
                  )}
                </div>
                {prerequisites.length > 0 && (
                  <div className="border-t border-line px-3.5 py-2.5 text-xs text-muted">
                    {text(lang, '選択すると中央に表示します', 'Select a task to focus it')}
                  </div>
                )}
              </aside>

              {/* Active task */}
              <div className="order-1 min-w-0 lg:col-span-2 xl:order-2 xl:col-span-1">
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
                    <Target className="h-6 w-6 text-muted/50" />
                    <p className="text-sm text-muted">
                      {text(lang, '表示できるタスクがありません。', 'No task available to display.')}
                    </p>
                  </div>
                )}
              </div>

              {/* Unlocks */}
              <aside className="panel order-3 self-start">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Unlock className="h-4 w-4 text-ok" />
                    {text(lang, '解放されるタスク', 'Unlocks')}
                  </div>
                  <span className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs text-muted">
                    {unlocks.length}
                  </span>
                </div>
                <div className="space-y-1.5 p-2.5">
                  {unlocks.length === 0 ? (
                    <div className="rounded-md border border-dashed border-line px-3 py-5 text-center text-xs leading-relaxed text-muted">
                      {text(lang, '派生タスクはありません（終端タスク）', 'No follow-up tasks (terminal)')}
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
                        active={task.id === effectiveFocusId}
                        onSelect={() => setFocusId(task.id)}
                      />
                    ))
                  )}
                </div>

                {downstreamPriority.length > 0 && (
                  <div className="border-t border-line p-2.5">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-amber-soft">
                      <Star className="h-3.5 w-3.5" />
                      {text(lang, 'この先の優先シグナル', 'Priority signals ahead')}
                    </div>
                    <ul className="space-y-1.5">
                      {downstreamPriority.map((signal) => (
                        <li
                          key={`${signal.priority.id}-${signal.viaTaskName}`}
                          className="rounded-md border border-amber/25 bg-amber/5 px-2.5 py-2"
                        >
                          <div className="flex items-center gap-1.5 text-xs text-amber-soft">
                            <ArrowRight className="h-3 w-3 shrink-0" />
                            <span className="truncate font-medium">{signal.itemName}</span>
                            <span className="ml-auto shrink-0 text-xs text-muted">
                              {signal.shortName}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted">
                            {text(
                              lang,
                              `${signal.depth}段階先 · ${signal.viaTaskName}`,
                              `${signal.depth} step(s) ahead · ${signal.viaTaskName}`,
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
                    <div className="border-t border-line px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {text(lang, 'このタスクで優先アイテムを解放', 'Unlocks a priority item')}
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
              <Target className="h-6 w-6 text-muted/50" />
              <p className="text-sm text-muted">
                {text(lang, '表示できるタスクがありません。', 'No task available to display.')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

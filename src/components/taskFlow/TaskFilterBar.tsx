import { useMemo, useState } from 'react';
import { CheckCircle2, Circle, ListFilter, Lock, Search, Star, X } from 'lucide-react';
import type { Lang, TaskNode, TaskStatus } from '../../types/tarkov';
import { getTaskStatus, type TaskGraph } from '../../services/taskGraphService';
import { classNames, text } from '../../utils/format';

export type TaskFilter = 'all' | 'incomplete' | 'completed' | 'favorites';

const FILTER_ORDER: TaskFilter[] = ['all', 'incomplete', 'completed', 'favorites'];

const FILTER_LABELS: Record<TaskFilter, { ja: string; en: string }> = {
  all: { ja: 'すべて', en: 'All' },
  incomplete: { ja: '未完了', en: 'Open' },
  completed: { ja: '完了', en: 'Done' },
  favorites: { ja: 'お気に入り', en: 'Favorites' },
};

const STATUS_ICON: Record<
  TaskStatus,
  { Icon: typeof CheckCircle2; className: string; ja: string; en: string }
> = {
  completed: { Icon: CheckCircle2, className: 'text-ok', ja: '完了', en: 'Completed' },
  ready: { Icon: Circle, className: 'text-amber', ja: '受注可能', en: 'Ready' },
  locked: { Icon: Lock, className: 'text-muted', ja: 'ロック中', en: 'Locked' },
};

function buildTaskSearchHaystack(task: TaskNode): string {
  const parts: string[] = [
    task.name,
    task.trader?.name ?? '',
    task.map?.name ?? '',
    task.map?.normalizedName ?? '',
  ];
  for (const objective of task.objectives) {
    parts.push(objective.description);
    for (const item of objective.items) {
      parts.push(item.name, item.shortName, item.localizedName, item.localizedShortName);
    }
  }
  for (const unlock of task.unlocks) {
    parts.push(unlock.itemName, unlock.shortName, unlock.localizedName, unlock.localizedShortName);
  }
  return parts.join(' ').toLowerCase();
}

function matchesTaskQuery(task: TaskNode, query: string): boolean {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return true;
  const haystack = buildTaskSearchHaystack(task);
  return tokens.every((token) => haystack.includes(token));
}

interface TaskFilterBarProps {
  tasks: TaskNode[];
  graph: TaskGraph;
  lang: Lang;
  filter: TaskFilter;
  counts: Record<TaskFilter, number>;
  completedSet: ReadonlySet<string>;
  favoriteTaskSet: ReadonlySet<string>;
  onFilterChange: (filter: TaskFilter) => void;
  onFocusTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
}

export function TaskFilterBar({
  tasks,
  graph,
  lang,
  filter,
  counts,
  completedSet,
  favoriteTaskSet,
  onFilterChange,
  onFocusTask,
  onToggleFavoriteTask,
}: TaskFilterBarProps) {
  const [query, setQuery] = useState('');
  const rows = useMemo(
    () =>
      tasks.map((task) => ({
        task,
        status: getTaskStatus(graph, task, completedSet),
        favorite: favoriteTaskSet.has(task.id),
      })),
    [tasks, graph, completedSet, favoriteTaskSet],
  );

  const visibleRows = useMemo(
    () => rows.filter(({ task }) => matchesTaskQuery(task, query)),
    [rows, query],
  );

  return (
    <section className="panel flex max-h-[380px] flex-col xl:max-h-[calc(100vh-108px)]">
      <div className="border-b border-line px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ListFilter className="h-4 w-4 text-amber" />
            {text(lang, 'タスク一覧', 'Tasks')}
          </div>
          <span className="font-mono text-xs text-muted">
            {visibleRows.length} / {rows.length}
          </span>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text(
              lang,
              'タスク名・トレーダー・マップ・アイテム',
              'Task, trader, map or item',
            )}
            aria-label={text(lang, 'タスク検索', 'Task search')}
            className="input h-9 py-1.5 pl-8 pr-8 text-[13px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={text(lang, '検索をクリア', 'Clear search')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          className="mt-2.5 flex flex-wrap gap-1"
          role="group"
          aria-label={text(lang, 'タスク絞り込み', 'Task filter')}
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
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-panel2 text-ink shadow-sm'
                    : 'text-muted hover:bg-panel2/60 hover:text-ink',
                )}
              >
                {key === 'favorites' && <Star className="h-3 w-3" />}
                {text(lang, FILTER_LABELS[key].ja, FILTER_LABELS[key].en)}
                <span className={active ? 'text-amber-soft' : 'text-muted'}>{counts[key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="px-3.5 py-6 text-center text-xs leading-relaxed text-muted">
          {query.trim()
            ? text(lang, '検索に一致するタスクがありません。', 'No tasks match your search.')
            : filter === 'favorites'
              ? text(
                  lang,
                  'お気に入りのタスクはまだありません。タスク詳細の星から追加できます。',
                  'No favorite tasks yet. Add one from the star in the task detail.',
                )
              : text(lang, '条件に一致するタスクがありません。', 'No tasks match this filter.')}
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
          {visibleRows.map(({ task, status, favorite }) => {
            const meta = STATUS_ICON[status];
            const StatusIcon = meta.Icon;
            return (
              <div
                key={task.id}
                className="group flex items-stretch rounded-md transition-colors hover:bg-panel2/70"
              >
                <button
                  type="button"
                  onClick={() => onFocusTask(task.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left"
                  title={task.name}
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
                      {task.trader?.name ?? '—'} · Lv.{task.minPlayerLevel}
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
                  title={favorite ? text(lang, 'お気に入り解除', 'Unfavorite') : text(lang, 'お気に入り', 'Favorite')}
                  className="flex w-8 shrink-0 items-center justify-center text-muted/70 transition-colors hover:text-amber"
                >
                  <Star className={classNames('h-3.5 w-3.5', favorite && 'fill-amber text-amber')} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

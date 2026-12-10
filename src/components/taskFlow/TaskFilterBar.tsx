import { useMemo, useState } from 'react';
import { ListFilter, Search, Star, X } from 'lucide-react';
import type { Lang, TaskNode } from '../../types/tarkov';
import { getTaskStatus, type TaskGraph } from '../../services/taskGraphService';
import { classNames, text } from '../../utils/format';

export type TaskFilter = 'all' | 'incomplete' | 'completed' | 'favorites';

const FILTER_ORDER: TaskFilter[] = ['all', 'incomplete', 'completed', 'favorites'];

const FILTER_LABELS: Record<TaskFilter, { ja: string; en: string }> = {
  all: { ja: 'すべて', en: 'ALL' },
  incomplete: { ja: '未完了', en: 'INCOMPLETE' },
  completed: { ja: '完了', en: 'COMPLETED' },
  favorites: { ja: 'お気に入り', en: 'FAVORITES' },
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
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-2">
          <ListFilter className="h-3.5 w-3.5 text-amber" />
          <span className="kicker text-ink/80">{text(lang, 'タスク一覧', 'TASK INDEX')}</span>
          <span className="font-mono text-[10px] text-muted/60">
            {visibleRows.length} / {rows.length} {text(lang, '件', 'TASKS')}
          </span>
        </div>

        <div
          className="flex shrink-0 overflow-x-auto border border-line bg-panel2/40 scrollbar-none"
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
                  'inline-flex items-center gap-1.5 border-r border-line px-2.5 py-1.5 font-mono text-[10px] tracking-wider transition-colors last:border-r-0',
                  active
                    ? 'bg-amber/15 text-amber-soft'
                    : 'text-muted hover:bg-panel2 hover:text-ink',
                )}
              >
                {key === 'favorites' && <Star className="h-2.5 w-2.5" />}
                {text(lang, FILTER_LABELS[key].ja, FILTER_LABELS[key].en)}
                <span className="text-muted/60">{counts[key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-b border-line bg-panel2/30 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted/60" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text(
              lang,
              'タスク名・トレーダー・マップ・アイテム名で検索',
              'Search task, trader, map or item names',
            )}
            aria-label={text(lang, 'タスク検索', 'Task search')}
            className="input w-full py-1.5 pl-8 pr-8 text-xs"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={text(lang, '検索をクリア', 'Clear search')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted/60 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="px-3 py-4 text-xs text-muted">
          {query.trim()
            ? text(lang, '検索に一致するタスクがありません。', 'No tasks match your search.')
            : filter === 'favorites'
              ? text(
                  lang,
                  'お気に入りのタスクはまだありません。タスク詳細の★から追加できます。',
                  'No favorite tasks yet. Add one from the ★ button in the task detail.',
                )
              : text(lang, '条件に一致するタスクがありません。', 'No tasks match this filter.')}
        </div>
      ) : (
        <div className="grid max-h-44 gap-1 overflow-y-auto p-2 sm:grid-cols-2 xl:grid-cols-3">
          {visibleRows.map(({ task, status, favorite }) => (
            <div
              key={task.id}
              className={classNames(
                'flex items-stretch border bg-panel2/30',
                status === 'completed'
                  ? 'border-ok/30'
                  : status === 'ready'
                    ? 'border-amber/30'
                    : 'border-line',
              )}
            >
              <button
                type="button"
                onClick={() => onFocusTask(task.id)}
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left transition-colors hover:bg-panel2"
                title={task.name}
              >
                <span
                  className={classNames(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    status === 'completed'
                      ? 'bg-ok'
                      : status === 'ready'
                        ? 'bg-amber'
                        : 'bg-locked',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium text-ink">{task.name}</span>
                  <span className="block truncate font-mono text-[9px] uppercase tracking-wide text-muted/60">
                    {task.trader?.name ?? '—'} · L{task.minPlayerLevel}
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
                className="flex w-7 shrink-0 items-center justify-center border-l border-line/70 text-muted/50 transition-colors hover:text-amber"
              >
                <Star className={classNames('h-3 w-3', favorite && 'fill-amber text-amber')} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

import { useMemo } from 'react';
import {
  CheckCircle2,
  Circle,
  Flag,
  Lock,
  MapPin,
  Route,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { Lang, TaskNode, TaskStatus } from '../../types/tarkov';
import {
  computeRoadmapRoute,
  type RoadmapStep,
  type TaskGraph,
} from '../../services/taskGraphService';
import { classNames, text } from '../../utils/format';
import { ItemIcon } from '../common/ItemIcon';

interface TaskRoadmapViewProps {
  graph: TaskGraph;
  target: TaskNode;
  lang: Lang;
  completedSet: ReadonlySet<string>;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
}

const STATUS_META: Record<
  TaskStatus,
  {
    icon: LucideIcon;
    row: string;
    node: string;
    badge: string;
    ja: string;
    en: string;
  }
> = {
  completed: {
    icon: CheckCircle2,
    row: 'border-ok/35 bg-ok/[0.05]',
    node: 'border-ok/60 bg-ok/15 text-ok',
    badge: 'status-completed',
    ja: '完了',
    en: 'COMPLETED',
  },
  ready: {
    icon: Circle,
    row: 'border-amber/45 bg-amber/[0.06]',
    node: 'border-amber/70 bg-amber/15 text-amber',
    badge: 'status-ready',
    ja: '次の一手',
    en: 'NEXT MOVE',
  },
  locked: {
    icon: Lock,
    row: 'border-locked/35 bg-locked/[0.04]',
    node: 'border-locked/60 bg-locked/10 text-muted/70',
    badge: 'status-locked',
    ja: '未解放',
    en: 'LOCKED',
  },
};

function RoadmapStepRow({
  step,
  lang,
  isLast,
  onFocusTask,
  onToggleTask,
}: {
  step: RoadmapStep;
  lang: Lang;
  isLast: boolean;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
}) {
  const meta = STATUS_META[step.status];
  const StatusIcon = meta.icon;
  const completed = step.status === 'completed';

  return (
    <li className="relative flex gap-2.5">
      <div className="flex w-7 shrink-0 flex-col items-center">
        <span
          className={classNames(
            'z-10 flex h-7 w-7 items-center justify-center border font-mono text-[10px]',
            meta.node,
          )}
        >
          {String(step.order).padStart(2, '0')}
        </span>
        {!isLast && <span className="h-full w-px flex-1 bg-line" aria-hidden="true" />}
      </div>

      <div
        className={classNames(
          'mb-1.5 flex min-w-0 flex-1 items-stretch border',
          meta.row,
          step.status === 'ready' && 'shadow-[0_0_0_1px_rgba(212,150,59,0.12)]',
        )}
      >
        <button
          type="button"
          onClick={() => onFocusTask(step.taskId)}
          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-panel2/60"
          title={text(lang, '中央パネルで開く', 'Open in active node')}
        >
          <StatusIcon className="h-3.5 w-3.5 shrink-0 text-muted/70" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-xs font-medium text-ink">{step.name}</span>
              {step.isTarget && (
                <span className="chip shrink-0 border-amber/40 text-amber-soft">
                  <Flag className="h-2.5 w-2.5" />
                  TARGET
                </span>
              )}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9px] uppercase tracking-wide text-muted/65">
              <span className="inline-flex items-center gap-1">
                <UserRound className="h-2.5 w-2.5" />
                {step.traderName}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-2.5 w-2.5" />
                {step.mapName ?? text(lang, '全マップ', 'ANY MAP')}
              </span>
              <span>LVL {step.minPlayerLevel}</span>
            </span>
          </span>
          <span
            className={classNames(
              'hidden shrink-0 border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider sm:inline',
              meta.badge,
            )}
          >
            {text(lang, meta.ja, meta.en)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleTask(step.taskId)}
          aria-label={
            completed
              ? text(lang, '完了を取り消す', 'Mark incomplete')
              : text(lang, '完了済みにする', 'Mark completed')
          }
          className={classNames(
            'flex w-9 shrink-0 items-center justify-center border-l transition-colors',
            completed
              ? 'border-ok/30 text-ok hover:bg-ok/10'
              : 'border-line text-muted hover:bg-amber/10 hover:text-amber',
          )}
        >
          {completed ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
        </button>
      </div>
    </li>
  );
}

export function TaskRoadmapView({
  graph,
  target,
  lang,
  completedSet,
  onFocusTask,
  onToggleTask,
}: TaskRoadmapViewProps) {
  const steps = useMemo(
    () => computeRoadmapRoute(graph, target.id, completedSet),
    [graph, target.id, completedSet],
  );

  const completedCount = steps.filter((step) => step.status === 'completed').length;
  const progress = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  const requiredItems = target.objectives
    .map((objective) => objective.item)
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 6);
  const unlockedItems = target.unlocks.slice(0, 6);

  return (
    <section className="panel overflow-hidden">
      <header className="border-b border-line px-3 py-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest2 text-muted">
              <Route className="h-3.5 w-3.5 text-amber" />
              {text(lang, 'ロードマップ / 手順', 'ROADMAP / STEP ORDER')}
            </div>
            <h2 className="mt-1 flex items-center gap-2 font-display text-lg font-semibold tracking-wide sm:text-xl">
              <Target className="h-4 w-4 shrink-0 text-amber" />
              <span className="truncate">{target.name}</span>
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-muted">
            <span>
              {completedCount}/{steps.length} {text(lang, '完了', 'DONE')}
            </span>
            <span className="text-muted/30">/</span>
            <span className="text-amber-soft">{progress}%</span>
          </div>
        </div>

        <div className="mt-2 h-1 w-full bg-slot">
          <div className="h-full bg-ok transition-[width]" style={{ width: `${progress}%` }} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-wider text-muted/65">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 bg-ok" /> {text(lang, '完了', 'COMPLETED')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 bg-amber" /> {text(lang, '次の一手', 'NEXT MOVE')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 bg-locked" /> {text(lang, '未解放', 'LOCKED')}
          </span>
        </div>
      </header>

      {(requiredItems.length > 0 || unlockedItems.length > 0) && (
        <div className="grid gap-2 border-b border-line bg-base/30 p-2.5 sm:grid-cols-2">
          {requiredItems.length > 0 && (
            <div>
              <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-muted/70">
                {text(lang, '要求アイテム', 'REQUIRED ITEMS')}
              </div>
              <ul className="space-y-1">
                {requiredItems.map((item, index) => (
                  <li
                    key={`${item.id}-${index}`}
                    className="flex items-center gap-2 border border-line/70 bg-panel2/35 px-1.5 py-1"
                  >
                    <ItemIcon
                      iconLink={item.iconLink}
                      gridImageLink={item.gridImageLink}
                      name={item.name}
                      categories={item.categories}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-ink/85">{item.name}</span>
                    <span className="shrink-0 font-mono text-[9px] text-muted/60">{item.shortName}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {unlockedItems.length > 0 && (
            <div>
              <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-ok/80">
                {text(lang, '解放報酬', 'UNLOCK REWARDS')}
              </div>
              <ul className="space-y-1">
                {unlockedItems.map((unlock) => (
                  <li
                    key={`${unlock.itemId}-${unlock.traderNormalized}-${unlock.level}`}
                    className="flex items-center gap-2 border border-line/70 bg-panel2/35 px-1.5 py-1"
                  >
                    <ItemIcon
                      iconLink={unlock.iconLink}
                      gridImageLink={unlock.gridImageLink}
                      name={unlock.itemName}
                      categories={unlock.categories}
                      size="sm"
                      wide
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-ink/85">
                      {unlock.itemName}
                    </span>
                    <span className="shrink-0 font-mono text-[9px] text-muted/60">LL{unlock.level}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="p-3">
        {steps.length === 0 ? (
          <p className="border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
            {text(
              lang,
              'このタスクまでのステップデータがありません。',
              'No step data is available for this target.',
            )}
          </p>
        ) : (
          <ol>
            {steps.map((step, index) => (
              <RoadmapStepRow
                key={step.taskId}
                step={step}
                lang={lang}
                isLast={index === steps.length - 1}
                onFocusTask={onFocusTask}
                onToggleTask={onToggleTask}
              />
            ))}
          </ol>
        )}
      </div>

      <footer className="border-t border-line px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted/50">
        {text(
          lang,
          '前提を完了すると次のステップが受注可能になります。行をクリックで中央ノードへ。',
          'Complete a prerequisite to unlock the next step. Click a row to focus the node.',
        )}
      </footer>
    </section>
  );
}

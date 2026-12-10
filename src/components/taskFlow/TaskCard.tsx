import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  MapPin,
  Package,
  RotateCcw,
  ShieldAlert,
  Star,
  Target,
  UserRound,
} from 'lucide-react';
import type { Lang, TaskNode } from '../../types/tarkov';
import { matchPriorityItem } from '../../data/priorityItems';
import { classNames, text } from '../../utils/format';

interface TaskCardProps {
  task: TaskNode;
  lang: Lang;
  completed: boolean;
  onToggle: () => void;
}

export function TaskCard({ task, lang, completed, onToggle }: TaskCardProps) {
  return (
    <article
      className={classNames(
        'panel relative overflow-hidden',
        completed ? 'border-ok/30' : 'border-line',
      )}
    >
      <div
        className={classNames(
          'h-0.5 w-full',
          completed ? 'bg-ok' : 'bg-amber',
        )}
      />
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest2 text-muted">
              <Target className="h-3 w-3 text-amber" />
              ACTIVE NODE
              <span className="text-muted/40">/</span>
              <span className="truncate text-muted/60">{task.id}</span>
            </div>
            <h2 className="mt-1.5 text-balance font-display text-xl font-semibold leading-tight tracking-wide sm:text-2xl">
              {task.name}
            </h2>
          </div>
          <span
            className={classNames(
              'inline-flex shrink-0 items-center gap-1.5 border px-2 py-1 font-mono text-[10px] uppercase tracking-wider',
              completed
                ? 'border-ok/40 bg-ok/10 text-ok'
                : 'border-amber/40 bg-amber/10 text-amber-soft',
            )}
          >
            {completed ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
            {completed ? text(lang, '完了', 'COMPLETED') : text(lang, '未完了', 'PENDING')}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {task.trader && (
            <span className="chip border-info/30 text-info">
              <UserRound className="h-2.5 w-2.5" />
              {task.trader.name}
            </span>
          )}
          {task.map && (
            <span className="chip">
              <MapPin className="h-2.5 w-2.5" />
              {task.map.name}
            </span>
          )}
          <span className="chip">
            LVL <span className="text-ink">{task.minPlayerLevel}</span>
          </span>
          {task.kappaRequired && (
            <span className="chip border-amber/50 text-amber-soft">
              <Star className="h-2.5 w-2.5" />
              KAPPA
            </span>
          )}
          {task.lightkeeperRequired && (
            <span className="chip border-danger/40 text-danger">
              <ShieldAlert className="h-2.5 w-2.5" />
              LIGHTKEEPER
            </span>
          )}
        </div>

        <div className="mt-4">
          <div className="divider-label mb-2">
            OBJECTIVES <span className="text-muted/50">{task.objectives.length}</span>
          </div>
          {task.objectives.length === 0 ? (
            <p className="border border-dashed border-line px-3 py-3 text-xs text-muted">
              {text(lang, 'このタスクの達成条件データはありません。', 'No objective data is available for this task.')}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {task.objectives.map((objective, index) => {
                const label = objective.description || objective.item?.name || '—';
                return (
                  <li
                    key={objective.id}
                    className="flex items-start gap-2.5 border border-line/70 bg-panel2/40 px-2.5 py-2"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-line bg-base font-mono text-[9px] text-muted">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1.5 text-xs leading-relaxed text-ink/90">
                        {objective.item ? (
                          <Package className="mt-0.5 h-3 w-3 shrink-0 text-amber/80" />
                        ) : (
                          <Target className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
                        )}
                        <span>{label}</span>
                      </div>
                      {objective.item && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="chip border-amber/25 bg-amber/5 text-amber-soft">
                            {objective.item.shortName}
                          </span>
                          {objective.count !== null && (
                            <span className="font-mono text-[10px] text-muted">
                              × {objective.count.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US')}
                            </span>
                          )}
                          {objective.foundInRaid && (
                            <span className="chip border-danger/40 bg-danger/10 text-danger">FiR</span>
                          )}
                          {objective.optional && (
                            <span className="chip text-muted/70">{text(lang, '任意', 'OPTIONAL')}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-4">
          <div className="divider-label mb-2">
            UNLOCK REWARDS <span className="text-muted/50">{task.unlocks.length}</span>
          </div>
          {task.unlocks.length === 0 ? (
            <p className="border border-dashed border-line px-3 py-3 text-xs text-muted">
              {text(lang, '購入解放報酬はありません。', 'No purchase unlocks recorded.')}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {task.unlocks.map((unlock) => {
                const priority = matchPriorityItem(unlock.itemName);
                return (
                  <li
                    key={`${unlock.itemId}-${unlock.traderNormalized}-${unlock.level}`}
                    className={classNames(
                      'flex items-center justify-between gap-2 border px-2.5 py-2',
                      priority
                        ? 'border-amber/40 bg-amber/5'
                        : 'border-line/70 bg-panel2/40',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        {priority && <Star className="h-3 w-3 shrink-0 text-amber" />}
                        <span className="truncate">{unlock.itemName}</span>
                        {priority && (
                          <span className="chip border-amber/40 text-amber-soft">PRIORITY</span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted">
                        {unlock.traderName} · LL{unlock.level}
                        {unlock.categories.length > 0 && ` · ${unlock.categories.join(' / ')}`}
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted/50" />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {task.traderStanding.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {task.traderStanding.map((standing) => (
              <span key={standing.traderName} className="chip border-ok/30 text-ok">
                {standing.traderName} +{standing.standing.toFixed(2)}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 border-t border-line pt-3">
          <button
            type="button"
            onClick={onToggle}
            className={classNames('btn w-full', completed ? 'btn-ok' : 'btn-amber')}
          >
            {completed ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                {text(lang, '完了を取り消す', 'MARK AS INCOMPLETE')}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {text(lang, '完了済みにする', 'MARK AS COMPLETED')}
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
  completed: boolean;
  priority?: boolean;
  onSelect: () => void;
}

export function TaskListRow({ task, lang, completed, priority, onSelect }: TaskListRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={classNames(
        'group flex w-full items-center gap-2.5 border px-2.5 py-2 text-left transition-colors',
        completed
          ? 'border-ok/25 bg-ok/5 hover:border-ok/50'
          : 'border-line bg-panel2/40 hover:border-amber/40 hover:bg-panel2',
      )}
    >
      <span
        className={classNames(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
          completed ? 'border-ok/60 text-ok' : 'border-amber/50 text-amber',
        )}
      >
        {completed ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium text-ink">{task.name}</span>
          {priority && <Star className="h-2.5 w-2.5 shrink-0 text-amber" />}
        </span>
        <span className="mt-0.5 flex items-center gap-1 truncate font-mono text-[9px] uppercase tracking-wide text-muted/70">
          {task.trader?.name ?? '—'}
          <span className="text-muted/30">/</span>
          {task.map?.name ?? text(lang, '全マップ', 'ANY MAP')}
        </span>
      </span>
      <span className="shrink-0 font-mono text-[9px] text-muted/60">L{task.minPlayerLevel}</span>
    </button>
  );
}

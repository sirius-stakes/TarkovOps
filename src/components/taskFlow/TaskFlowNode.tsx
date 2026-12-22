import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { CheckCircle2, Circle, Lock, Star } from 'lucide-react';
import type { Lang, TaskNode, TaskStatus } from '../../types/tarkov';
import { classNames, text } from '../../utils/format';

export interface TaskFlowNodeData extends Record<string, unknown> {
  task: TaskNode;
  status: TaskStatus;
  favorite: boolean;
  dimmed: boolean;
  isSelected: boolean;
  traderColor: string;
  lang: Lang;
  onToggleFavorite: (taskId: string) => void;
}

const TRADER_COLORS: Record<string, string> = {
  prapor: '#E05A4E',
  therapist: '#9B7EDE',
  skier: '#F28C28',
  peacekeeper: '#4F9CF9',
  mechanic: '#2FB8B0',
  ragman: '#E36AA8',
  jaeger: '#8FCB5A',
  lightkeeper: '#F4D35E',
  ref: '#C08457',
  fence: '#8E938B',
  'btr-driver': '#7A8FA6',
};

const FALLBACK_TRADER_COLOR = '#7A8FA6';

export function getTraderColor(task: TaskNode): string {
  const key = (task.trader?.normalizedName ?? task.trader?.name ?? '').trim().toLowerCase();
  return TRADER_COLORS[key] ?? FALLBACK_TRADER_COLOR;
}

const STATUS_META: Record<
  TaskStatus,
  {
    Icon: typeof CheckCircle2;
    iconClass: string;
    surfaceClass: string;
    ja: string;
    en: string;
  }
> = {
  completed: {
    Icon: CheckCircle2,
    iconClass: 'text-ok',
    surfaceClass: 'border-ok/60 bg-ok/10',
    ja: '完了',
    en: 'Completed',
  },
  ready: {
    Icon: Circle,
    iconClass: 'text-amber',
    surfaceClass: 'border-amber/60 bg-amber/10',
    ja: '受注可能',
    en: 'Ready',
  },
  locked: {
    Icon: Lock,
    iconClass: 'text-muted',
    surfaceClass: 'border-line bg-panel2',
    ja: 'ロック中',
    en: 'Locked',
  },
};

export const TaskFlowNode = memo(function TaskFlowNode({ data }: NodeProps) {
  const nodeData = data as TaskFlowNodeData;
  const meta = STATUS_META[nodeData.status];
  const StatusIcon = meta.Icon;

  return (
    <div
      className={classNames(
        'task-flow-node relative flex h-full w-full items-stretch overflow-hidden rounded-md border shadow-sm transition-[opacity,border-color,box-shadow] duration-150',
        nodeData.isSelected
          ? 'border-amber bg-panel-active ring-2 ring-amber/80 ring-offset-1 ring-offset-base'
          : meta.surfaceClass,
        !nodeData.isSelected && 'hover:border-ink/35',
      )}
      style={{ opacity: nodeData.dimmed ? 0.16 : 1 }}
    >
      <span
        className="w-1.5 shrink-0"
        style={{ backgroundColor: nodeData.traderColor }}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-2 py-1.5">
        <div className="flex items-start gap-1">
          <span className="line-clamp-2 min-w-0 flex-1 text-[11px] font-medium leading-[1.25] text-ink">
            {nodeData.task.name}
          </span>
          <button
            type="button"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              nodeData.onToggleFavorite(nodeData.task.id);
            }}
            aria-pressed={nodeData.favorite}
            aria-label={
              nodeData.favorite
                ? text(nodeData.lang, 'お気に入りから外す', 'Remove from favorites')
                : text(nodeData.lang, 'お気に入りに追加', 'Add to favorites')
            }
            className="nodrag nopan -mr-0.5 -mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted transition-colors hover:text-amber"
          >
            <Star
              className={classNames('h-3 w-3', nodeData.favorite && 'fill-amber text-amber')}
            />
          </button>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[10px] leading-none text-muted">
            {nodeData.task.trader?.name ?? text(nodeData.lang, 'トレーダー不明', 'No trader')}
          </span>
          <StatusIcon
            className={classNames('h-3 w-3 shrink-0', meta.iconClass)}
            aria-label={text(nodeData.lang, meta.ja, meta.en)}
          />
        </div>
      </div>
      <Handle
        type="target"
        position={Position.Left}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent"
      />
    </div>
  );
});

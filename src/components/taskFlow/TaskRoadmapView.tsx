import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type NodeTypes,
} from '@xyflow/react';
import { graphlib, layout } from '@dagrejs/dagre';
import { GitBranch, Route, Star, X } from 'lucide-react';
import type {
  BarterOfferModel,
  ItemModel,
  Lang,
  TaskNode,
} from '../../types/tarkov';
import {
  getTaskStatus,
  type TaskGraph,
} from '../../services/taskGraphService';
import { classNames, text } from '../../utils/format';
import { TaskCard } from './TaskCard';
import {
  TaskFlowNode as TaskFlowNodeComponent,
  getTraderColor,
  type TaskFlowNodeData,
} from './TaskFlowNode';

type FlowMode = 'all' | 'related';

type TaskFlowGraphNode = Node<TaskFlowNodeData, 'taskNode'>;

interface TaskRoadmapViewProps {
  graph: TaskGraph;
  target: TaskNode;
  lang: Lang;
  completedSet: ReadonlySet<string>;
  favoriteTaskSet: ReadonlySet<string>;
  favoriteItemSet: ReadonlySet<string>;
  itemsById: ReadonlyMap<string, ItemModel>;
  bartersByOfferedId: ReadonlyMap<string, BarterOfferModel[]>;
  focusRequest?: number;
  onFocusTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleFavoriteTask: (taskId: string) => void;
  onToggleFavoriteItem: (itemId: string) => void;
}

const NODE_WIDTH = 208;
const NODE_HEIGHT = 58;
const NODE_TYPES = { taskNode: TaskFlowNodeComponent } as NodeTypes;

interface LayoutNode {
  id: string;
  x: number;
  y: number;
}

interface LayoutEdge {
  id: string;
  source: string;
  target: string;
}

interface FlowLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
}

function collectChainIds(graph: TaskGraph, targetId: string): Set<string> {
  const result = new Set<string>();
  const upstreamStack = [targetId];
  while (upstreamStack.length > 0) {
    const id = upstreamStack.pop() as string;
    if (result.has(id)) continue;
    result.add(id);
    const task = graph.byId.get(id);
    if (!task) continue;
    for (const requirement of task.requirements) {
      if (graph.byId.has(requirement.taskId) && !result.has(requirement.taskId)) {
        upstreamStack.push(requirement.taskId);
      }
    }
  }

  const downstreamStack = [targetId];
  const downstreamSeen = new Set<string>([targetId]);
  while (downstreamStack.length > 0) {
    const id = downstreamStack.pop() as string;
    result.add(id);
    for (const childId of graph.unlocks.get(id) ?? []) {
      if (!graph.byId.has(childId) || downstreamSeen.has(childId)) continue;
      downstreamSeen.add(childId);
      downstreamStack.push(childId);
    }
  }
  return result;
}

function collectIsolatedIds(graph: TaskGraph): Set<string> {
  const isolated = new Set<string>();
  for (const task of graph.tasks) {
    const prerequisites = (graph.prerequisites.get(task.id) ?? []).filter((id) =>
      graph.byId.has(id),
    );
    const unlocks = (graph.unlocks.get(task.id) ?? []).filter((id) => graph.byId.has(id));
    if (prerequisites.length === 0 && unlocks.length === 0) isolated.add(task.id);
  }
  return isolated;
}

function computeFlowLayout(
  graph: TaskGraph,
  mode: FlowMode,
  showIsolated: boolean,
  relatedIds: ReadonlySet<string> | null,
  isolatedIds: ReadonlySet<string>,
): FlowLayout {
  const included = new Set<string>();
  for (const task of graph.tasks) {
    if (mode === 'related') {
      if (relatedIds?.has(task.id)) included.add(task.id);
    } else if (showIsolated || !isolatedIds.has(task.id)) {
      included.add(task.id);
    }
  }

  const flowGraph = new graphlib.Graph();
  flowGraph.setGraph({
    rankdir: 'LR',
    nodesep: 26,
    ranksep: 112,
    marginx: 28,
    marginy: 28,
  });
  flowGraph.setDefaultEdgeLabel(() => ({}));

  for (const task of graph.tasks) {
    if (included.has(task.id)) {
      flowGraph.setNode(task.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    }
  }

  const edges: LayoutEdge[] = [];
  const seenEdges = new Set<string>();
  for (const task of graph.tasks) {
    if (!included.has(task.id)) continue;
    for (const requirement of task.requirements) {
      if (!included.has(requirement.taskId)) continue;
      const edgeId = `${requirement.taskId}->${task.id}`;
      if (seenEdges.has(edgeId)) continue;
      seenEdges.add(edgeId);
      flowGraph.setEdge(requirement.taskId, task.id);
      edges.push({ id: edgeId, source: requirement.taskId, target: task.id });
    }
  }

  layout(flowGraph);

  const nodes: LayoutNode[] = [];
  for (const task of graph.tasks) {
    if (!included.has(task.id)) continue;
    const point = flowGraph.node(task.id);
    if (!point) continue;
    nodes.push({
      id: task.id,
      x: point.x - NODE_WIDTH / 2,
      y: point.y - NODE_HEIGHT / 2,
    });
  }

  return { nodes, edges };
}

function TaskRoadmapFlowchart({
  graph,
  target,
  lang,
  completedSet,
  favoriteTaskSet,
  favoriteItemSet,
  itemsById,
  bartersByOfferedId,
  focusRequest = 0,
  onFocusTask,
  onToggleTask,
  onToggleFavoriteTask,
  onToggleFavoriteItem,
}: TaskRoadmapViewProps) {
  const [mode, setMode] = useState<FlowMode>('all');
  const [showIsolated, setShowIsolated] = useState(true);
  const [selectionActive, setSelectionActive] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  const fitViewRef = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const skipCenterRef = useRef<string | null>(null);
  const prevTargetRef = useRef(target.id);
  const prevFocusRequestRef = useRef(focusRequest);

  const isolatedIds = useMemo(() => collectIsolatedIds(graph), [graph]);
  const chainIds = useMemo(
    () => collectChainIds(graph, target.id),
    [graph, target.id],
  );
  const relatedIdsForLayout = mode === 'related' ? chainIds : null;

  const flowLayout = useMemo(
    () => computeFlowLayout(graph, mode, showIsolated, relatedIdsForLayout, isolatedIds),
    [graph, mode, showIsolated, relatedIdsForLayout, isolatedIds],
  );
  const layoutKey = `${mode}:${showIsolated ? 'isolated' : 'main'}:${
    mode === 'related' ? target.id : ''
  }`;

  const highlightActive = selectionActive || mode === 'related';

  const overall = useMemo(() => {
    let completed = 0;
    let ready = 0;
    for (const task of graph.tasks) {
      const status = getTaskStatus(graph, task, completedSet);
      if (status === 'completed') completed += 1;
      else if (status === 'ready') ready += 1;
    }
    return { total: graph.tasks.length, completed, ready };
  }, [graph, completedSet]);

  const displayNodes = useMemo<TaskFlowGraphNode[]>(() => {
    const nodes: TaskFlowGraphNode[] = [];
    for (const layoutNode of flowLayout.nodes) {
      const task = graph.byId.get(layoutNode.id);
      if (!task) continue;
      const status = getTaskStatus(graph, task, completedSet);
      const inChain = chainIds.has(task.id);
      nodes.push({
        id: task.id,
        type: 'taskNode',
        position: { x: layoutNode.x, y: layoutNode.y },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        style: { width: NODE_WIDTH, height: NODE_HEIGHT },
        draggable: false,
        selectable: false,
        connectable: false,
        data: {
          task,
          status,
          favorite: favoriteTaskSet.has(task.id),
          dimmed: highlightActive && !inChain,
          isSelected: task.id === target.id,
          traderColor: getTraderColor(task),
          lang,
          onToggleFavorite: onToggleFavoriteTask,
        },
      });
    }
    return nodes;
  }, [
    flowLayout.nodes,
    graph,
    completedSet,
    chainIds,
    highlightActive,
    target.id,
    favoriteTaskSet,
    lang,
    onToggleFavoriteTask,
  ]);

  const displayEdges = useMemo<Edge[]>(() => {
    return flowLayout.edges.map((edge) => {
      const edgeInChain = chainIds.has(edge.source) && chainIds.has(edge.target);
      const highlighted = highlightActive && edgeInChain;
      const dimmed = highlightActive && !edgeInChain;
      const stroke = highlighted ? 'var(--flow-edge-active)' : 'var(--flow-edge-base)';
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        selectable: false,
        focusable: false,
        style: {
          stroke,
          strokeWidth: highlighted ? 2.2 : 1.5,
          opacity: dimmed ? 0.06 : highlighted ? 0.95 : 0.6,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: stroke,
        },
      };
    });
  }, [flowLayout.edges, chainIds, highlightActive]);

  useEffect(() => {
    if (!nodesInitialized) return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void fitViewRef.fitView({
          padding: 0.12,
          maxZoom: 1.1,
          duration: 300,
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [nodesInitialized, layoutKey, fitViewRef]);

  useEffect(() => {
    const targetChanged = prevTargetRef.current !== target.id;
    const requestChanged = prevFocusRequestRef.current !== focusRequest;
    if (!targetChanged && !requestChanged) return;
    prevTargetRef.current = target.id;
    prevFocusRequestRef.current = focusRequest;
    setSelectionActive(true);
    setDetailTaskId(target.id);
    if (mode !== 'all' && targetChanged) return;
    if (skipCenterRef.current === target.id) {
      skipCenterRef.current = null;
      return;
    }
    const layoutNode = flowLayout.nodes.find((entry) => entry.id === target.id);
    if (!layoutNode) return;
    const timer = window.setTimeout(() => {
      void fitViewRef.setCenter(
        layoutNode.x + NODE_WIDTH / 2,
        layoutNode.y + NODE_HEIGHT / 2,
        { zoom: 1, duration: 450 },
      );
    }, 30);
    return () => window.clearTimeout(timer);
  }, [target.id, focusRequest, mode, flowLayout.nodes, fitViewRef]);

  const handleNodeClick = useCallback<NodeMouseHandler<TaskFlowGraphNode>>(
    (_event, node) => {
      setDetailTaskId(node.id);
      setSelectionActive(true);
      if (node.id !== target.id) {
        skipCenterRef.current = mode === 'all' ? node.id : null;
        onFocusTask(node.id);
      }
    },
    [target.id, mode, onFocusTask],
  );

  const handlePaneClick = useCallback(() => {
    setDetailTaskId(null);
  }, []);

  const detailTask = detailTaskId ? (graph.byId.get(detailTaskId) ?? null) : null;

  useEffect(() => {
    if (!detailTaskId) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailTaskId(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [detailTaskId]);

  const miniMapNodeColor = useCallback((node: Node) => {
    const nodeData = node.data as unknown as TaskFlowNodeData;
    if (nodeData.status === 'completed') return '#4CAF50';
    if (nodeData.status === 'ready') return '#F59E0B';
    return '#646B62';
  }, []);

  const progress = overall.total > 0 ? Math.round((overall.completed / overall.total) * 100) : 0;

  return (
    <section className="panel overflow-hidden">
      <header className="border-b border-line px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-wide">
              <GitBranch className="h-4 w-4 text-amber" />
              {text(lang, 'フローチャート', 'Task Flowchart')}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              {text(
                lang,
                `全${overall.total}タスクを依存関係で接続しています。ノードをクリックすると前後のルートを強調し、詳細を右側に表示します。`,
                `All ${overall.total} tasks connected by prerequisites. Click a node to highlight its route and open details on the right.`,
              )}
            </p>
          </div>
          <div className="w-full min-w-[170px] max-w-[220px]">
            <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
              <span>
                {text(lang, '完了', 'Completed')}{' '}
                <span className="font-mono text-ink">
                  {overall.completed}/{overall.total}
                </span>
              </span>
              <span className="font-mono">{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slot">
              <div
                className="h-full rounded-full bg-ok transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-md border border-line bg-panel2/50 p-1"
            role="group"
            aria-label={text(lang, '表示モード切替', 'Display mode')}
          >
            <button
              type="button"
              onClick={() => setMode('all')}
              aria-pressed={mode === 'all'}
              className={classNames(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                mode === 'all'
                  ? 'bg-amber/15 text-amber-soft'
                  : 'text-muted hover:text-ink',
              )}
            >
              <GitBranch className="h-3.5 w-3.5" />
              {text(lang, '全タスク表示', 'All tasks')}
            </button>
            <button
              type="button"
              onClick={() => setMode('related')}
              aria-pressed={mode === 'related'}
              className={classNames(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                mode === 'related'
                  ? 'bg-amber/15 text-amber-soft'
                  : 'text-muted hover:text-ink',
              )}
            >
              <Route className="h-3.5 w-3.5" />
              {text(lang, '関連ツリーのみ', 'Related tree only')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowIsolated((current) => !current)}
            aria-pressed={showIsolated}
            className="inline-flex items-center gap-2 rounded-md border border-line bg-panel2/50 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-amber/40"
          >
            <span
              className={classNames(
                'relative h-4 w-7 shrink-0 rounded-full border transition-colors',
                showIsolated ? 'border-amber bg-amber/25' : 'border-line bg-base',
              )}
              aria-hidden="true"
            >
              <span
                className={classNames(
                  'absolute top-0.5 h-2.5 w-2.5 rounded-full transition-all',
                  showIsolated ? 'left-3.5 bg-amber' : 'left-0.5 bg-muted',
                )}
              />
            </span>
            {text(lang, showIsolated ? '単発タスクを表示' : '単発タスクを非表示', showIsolated ? 'Show isolated tasks' : 'Hide isolated tasks')}
            <span className="font-mono text-muted">{isolatedIds.size}</span>
          </button>

          {selectionActive && (
            <div className="inline-flex min-w-0 items-center gap-2 rounded-md border border-amber/40 bg-amber/10 px-2.5 py-1.5 text-xs text-amber-soft">
              <Star className="h-3 w-3 shrink-0 fill-amber text-amber" />
              <span className="max-w-[220px] truncate">
                {text(lang, '選択中', 'Selected')}: {target.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectionActive(false);
                  setDetailTaskId(null);
                }}
                aria-label={text(lang, '選択とハイライトを解除', 'Clear selection and highlight')}
                className="ml-0.5 shrink-0 text-amber-soft transition-colors hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-ok" /> {text(lang, '完了', 'Completed')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-amber" /> {text(lang, '受注可能', 'Ready')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-locked" /> {text(lang, 'ロック中', 'Locked')}
            </span>
          </div>
        </div>
      </header>

      <div
        className="task-flow-canvas relative w-full"
        style={{ height: 'clamp(480px, 72vh, 820px)' }}
      >
        <ReactFlow<TaskFlowGraphNode, Edge>
          nodes={displayNodes}
          edges={displayEdges}
          nodeTypes={NODE_TYPES}
          onNodeClick={handleNodeClick}
          onPaneClick={handlePaneClick}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          fitView
          fitViewOptions={{ padding: 0.12, maxZoom: 1.1 }}
          minZoom={0.04}
          maxZoom={1.8}
          zoomOnScroll
          zoomOnPinch
          panOnDrag
          className="task-flow-canvas"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1}
            color="var(--flow-grid-color)"
          />
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor={miniMapNodeColor}
            style={{ width: 168, height: 112 }}
            ariaLabel={text(lang, 'フローチャートのミニマップ', 'Flowchart minimap')}
          />
          <Controls
            position="bottom-right"
            showInteractive={false}
            style={{ bottom: 136, right: 0 }}
          />
        </ReactFlow>

        {flowLayout.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-muted">
            {text(lang, '表示できるタスクがありません。', 'No tasks are available to display.')}
          </div>
        )}
      </div>

      {detailTask && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label={text(lang, '詳細を閉じる', 'Close details')}
            onClick={() => setDetailTaskId(null)}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="flow-task-detail-title"
            className="relative flex h-full w-full max-w-lg flex-col border-l border-line bg-base shadow-panel"
          >
            <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <h3
                  id="flow-task-detail-title"
                  className="text-xs font-medium text-muted"
                >
                  {text(lang, 'タスク詳細', 'Task details')}
                </h3>
                <div className="mt-0.5 truncate text-sm font-semibold text-ink">
                  {detailTask.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTaskId(null)}
                className="btn btn-ghost btn-icon shrink-0"
                aria-label={text(lang, '閉じる', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-3">
              <TaskCard
                task={detailTask}
                lang={lang}
                status={getTaskStatus(graph, detailTask, completedSet)}
                favorite={favoriteTaskSet.has(detailTask.id)}
                favoriteItemSet={favoriteItemSet}
                itemsById={itemsById}
                bartersByOfferedId={bartersByOfferedId}
                onToggle={() => onToggleTask(detailTask.id)}
                onToggleFavorite={() => onToggleFavoriteTask(detailTask.id)}
                onToggleFavoriteItem={onToggleFavoriteItem}
              />
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

export function TaskRoadmapView(props: TaskRoadmapViewProps) {
  return (
    <ReactFlowProvider>
      <TaskRoadmapFlowchart {...props} />
    </ReactFlowProvider>
  );
}

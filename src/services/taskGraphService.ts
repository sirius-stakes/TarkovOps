import {
  PRIORITY_ITEMS,
  matchPriorityItemRef,
  type PriorityItemDefinition,
} from '../data/priorityItems';
import type { Lang, TaskNode, TaskStatus } from '../types/tarkov';

export interface TaskGraph {
  tasks: TaskNode[];
  byId: Map<string, TaskNode>;
  /** taskId -> ids of tasks that unlock it (direct prerequisites). */
  prerequisites: Map<string, string[]>;
  /** taskId -> ids of tasks unlocked by completing it. */
  unlocks: Map<string, string[]>;
}

export function buildTaskGraph(tasks: TaskNode[]): TaskGraph {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const prerequisites = new Map<string, string[]>();
  const unlocks = new Map<string, string[]>();

  for (const task of tasks) {
    const prereqIds: string[] = [];
    for (const requirement of task.requirements) {
      if (!requirement.taskId) continue;
      prereqIds.push(requirement.taskId);
      const children = unlocks.get(requirement.taskId) ?? [];
      if (!children.includes(task.id)) children.push(task.id);
      unlocks.set(requirement.taskId, children);
    }
    prerequisites.set(task.id, prereqIds);
  }

  return { tasks, byId, prerequisites, unlocks };
}

/**
 * Longest prerequisite chain reaching each task: 0 for entry tasks, 1 for a
 * task whose deepest prerequisite is an entry task, and so on. Used by the
 * sequence roadmap to place tasks in left-to-right dependency stages.
 *
 * Cycles in upstream data are tolerated: a back-edge contributes 0 so the
 * traversal always terminates.
 */
export function computeDependencyDepths(graph: TaskGraph): Map<string, number> {
  const depths = new Map<string, number>();
  const visiting = new Set<string>();

  const visit = (taskId: string): number => {
    const cached = depths.get(taskId);
    if (cached !== undefined) return cached;
    if (visiting.has(taskId)) return 0;

    visiting.add(taskId);
    let deepest = 0;
    for (const prerequisiteId of graph.prerequisites.get(taskId) ?? []) {
      if (!graph.byId.has(prerequisiteId)) continue;
      deepest = Math.max(deepest, visit(prerequisiteId) + 1);
    }
    visiting.delete(taskId);
    depths.set(taskId, deepest);
    return deepest;
  };

  for (const task of graph.tasks) visit(task.id);
  return depths;
}

export interface RouteStep {
  taskId: string;
  name: string;
  traderName: string;
  completed: boolean;
  /** 1-based order within the incomplete portion of the route. */
  order: number | null;
}

export interface PrerequisiteRoute {
  targetId: string;
  targetName: string;
  steps: RouteStep[];
  incompleteCount: number;
  /** True when every prerequisite on the route is already completed. */
  ready: boolean;
}

/**
 * Walks prerequisites depth-first and returns a de-duplicated, dependency-safe
 * order (prerequisites before dependants). Completed tasks are treated as
 * satisfied and are not traversed again, matching the "what do I still need to
 * do" use case.
 */
export function computePrerequisiteRoute(
  graph: TaskGraph,
  targetId: string,
  completedTaskIds: ReadonlySet<string>,
): PrerequisiteRoute {
  const target = graph.byId.get(targetId);
  const ordered: string[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (taskId: string): void => {
    if (completedTaskIds.has(taskId)) return;
    if (visited.has(taskId) || visiting.has(taskId)) return;

    const node = graph.byId.get(taskId);
    if (!node) return;

    visiting.add(taskId);
    for (const requirement of node.requirements) {
      visit(requirement.taskId);
    }
    visiting.delete(taskId);
    visited.add(taskId);
    ordered.push(taskId);
  };

  visit(targetId);

  const steps: RouteStep[] = ordered.map((taskId, index) => {
    const node = graph.byId.get(taskId);
    return {
      taskId,
      name: node?.name ?? taskId,
      traderName: node?.trader?.name ?? '—',
      completed: false,
      order: index + 1,
    };
  });

  if (target && completedTaskIds.has(targetId)) {
    steps.push({
      taskId: targetId,
      name: target.name,
      traderName: target.trader?.name ?? '—',
      completed: true,
      order: null,
    });
  }

  return {
    targetId,
    targetName: target?.name ?? targetId,
    steps,
    incompleteCount: ordered.length,
    ready: ordered.length === 0,
  };
}

/** Every task id that transitively depends on the given task. */
export function collectDownstreamTaskIds(graph: TaskGraph, taskId: string, maxDepth = 3): string[] {
  const result: string[] = [];
  const seen = new Set<string>([taskId]);
  let frontier = [taskId];

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const childId of graph.unlocks.get(id) ?? []) {
        if (seen.has(childId)) continue;
        seen.add(childId);
        result.push(childId);
        next.push(childId);
      }
    }
    if (next.length === 0) break;
    frontier = next;
  }
  return result;
}

export interface DownstreamPriorityItem {
  itemId: string;
  itemName: string;
  shortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
  priority: PriorityItemDefinition;
  depth: number;
  viaTaskName: string;
}

/** Priority unlocks reachable within `maxDepth` follow-up tasks. */
export function findDownstreamPriorityItems(
  graph: TaskGraph,
  taskId: string,
  maxDepth = 3,
): DownstreamPriorityItem[] {
  const results: DownstreamPriorityItem[] = [];
  const seenItems = new Set<string>();
  const seenTasks = new Set<string>([taskId]);
  let frontier = [taskId];

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const childId of graph.unlocks.get(id) ?? []) {
        if (seenTasks.has(childId)) continue;
        seenTasks.add(childId);
        next.push(childId);
        const child = graph.byId.get(childId);
        if (!child) continue;
        for (const unlock of child.unlocks) {
          const priority = matchPriorityItemRef(unlock.itemId, unlock.itemName);
          if (!priority || seenItems.has(priority.id)) continue;
          seenItems.add(priority.id);
          results.push({
            itemId: unlock.itemId,
            itemName: unlock.itemName,
            shortName: unlock.shortName,
            iconLink: unlock.iconLink,
            gridImageLink: unlock.gridImageLink,
            categories: unlock.categories,
            priority,
            depth,
            viaTaskName: child.name,
          });
        }
      }
    }
    if (next.length === 0) break;
    frontier = next;
  }

  return results;
}

export interface UnlockSource {
  taskId: string;
  taskName: string;
  traderName: string;
  level: number;
  taskTraderName: string | null;
  taskMapName: string | null;
}

export interface UnlockIndexEntry {
  key: string;
  /** Item id used for favorites / deep links; null for keyword-only placeholders. */
  itemId: string | null;
  itemName: string;
  shortName: string;
  localizedName: string;
  localizedShortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
  priority: PriorityItemDefinition | null;
  sources: UnlockSource[];
}

export interface RequiredItemSource {
  taskId: string;
  taskName: string;
  count: number | null;
  foundInRaid: boolean;
  optional: boolean;
  taskTraderName: string | null;
  taskMapName: string | null;
}

export interface RequiredItemEntry {
  key: string;
  itemId: string;
  itemName: string;
  shortName: string;
  localizedName: string;
  localizedShortName: string;
  iconLink: string | null;
  gridImageLink: string | null;
  categories: string[];
  priority: PriorityItemDefinition | null;
  sources: RequiredItemSource[];
}

function normalizedKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Builds the reverse lookup index for `finishRewards.offerUnlock`.
 * Only real unlock rewards from the current dataset are included; no dummy
 * placeholders are fabricated for hand-maintained priority definitions.
 */
export function buildUnlockIndex(tasks: TaskNode[]): UnlockIndexEntry[] {
  const byKey = new Map<string, UnlockIndexEntry>();

  for (const task of tasks) {
    for (const unlock of task.unlocks) {
      const key = normalizedKey(unlock.itemName);
      let entry = byKey.get(key);
      if (!entry) {
        entry = {
          key,
          itemId: unlock.itemId,
          itemName: unlock.itemName,
          shortName: unlock.shortName,
          localizedName: unlock.localizedName,
          localizedShortName: unlock.localizedShortName,
          iconLink: unlock.iconLink,
          gridImageLink: unlock.gridImageLink,
          categories: [...unlock.categories],
          priority: matchPriorityItemRef(unlock.itemId, unlock.itemName),
          sources: [],
        };
        byKey.set(key, entry);
      }
      if (!entry.sources.some((source) => source.taskId === task.id)) {
        entry.sources.push({
          taskId: task.id,
          taskName: task.name,
          traderName: unlock.traderName,
          level: unlock.level,
          taskTraderName: task.trader?.name ?? null,
          taskMapName: task.map?.name ?? null,
        });
      }
    }
  }

  const entries = Array.from(byKey.values());
  const priorityOrder = new Map(PRIORITY_ITEMS.map((item, index) => [item.id, index]));
  entries.sort((a, b) => {
    const aPriority = a.priority ? priorityOrder.get(a.priority.id) ?? 999 : 999;
    const bPriority = b.priority ? priorityOrder.get(b.priority.id) ?? 999 : 999;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.itemName.localeCompare(b.itemName, 'en');
  });

  return entries;
}

export function buildRequiredItemIndex(tasks: TaskNode[]): RequiredItemEntry[] {
  const byKey = new Map<string, RequiredItemEntry>();

  for (const task of tasks) {
    for (const objective of task.objectives) {
      const objectiveItems =
        objective.items.length > 0
          ? objective.items
          : objective.item
            ? [objective.item]
            : [];
      for (const item of objectiveItems) {
        const key = normalizedKey(item.name);
        let entry = byKey.get(key);
        if (!entry) {
          entry = {
            key,
            itemId: item.id,
            itemName: item.name,
            shortName: item.shortName,
            localizedName: item.localizedName,
            localizedShortName: item.localizedShortName,
            iconLink: item.iconLink,
            gridImageLink: item.gridImageLink,
            categories: item.categories,
            priority: matchPriorityItemRef(item.id, item.name),
            sources: [],
          };
          byKey.set(key, entry);
        }
        const duplicate = entry.sources.some(
          (source) =>
            source.taskId === task.id &&
            source.count === objective.count &&
            source.foundInRaid === objective.foundInRaid &&
            source.optional === objective.optional,
        );
        if (!duplicate) {
          entry.sources.push({
            taskId: task.id,
            taskName: task.name,
            count: objective.count,
            foundInRaid: objective.foundInRaid,
            optional: objective.optional,
            taskTraderName: task.trader?.name ?? null,
            taskMapName: task.map?.name ?? null,
          });
        }
      }
    }
  }

  const entries = Array.from(byKey.values());
  entries.sort((a, b) => {
    const aPriority = a.priority ? 0 : 1;
    const bPriority = b.priority ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.itemName.localeCompare(b.itemName, 'en');
  });
  return entries;
}

function matchesQuery(haystack: string, query: string): boolean {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const normalized = haystack.toLowerCase();
  return tokens.every((token) => normalized.includes(token));
}

export function searchUnlockEntries(
  entries: UnlockIndexEntry[],
  query: string,
): UnlockIndexEntry[] {
  if (!query.trim()) return entries;
  return entries.filter((entry) =>
    matchesQuery(
      [
        entry.itemName,
        entry.shortName,
        entry.localizedName,
        entry.localizedShortName,
        entry.categories.join(' '),
        entry.priority?.id ?? '',
        entry.sources
          .flatMap((source) => [
            source.taskName,
            source.traderName,
            source.taskTraderName ?? '',
            source.taskMapName ?? '',
          ])
          .join(' '),
      ].join(' '),
      query,
    ),
  );
}

export function searchRequiredItems(
  entries: RequiredItemEntry[],
  query: string,
): RequiredItemEntry[] {
  if (!query.trim()) return entries;
  return entries.filter((entry) =>
    matchesQuery(
      [
        entry.itemName,
        entry.shortName,
        entry.localizedName,
        entry.localizedShortName,
        entry.categories.join(' '),
        entry.priority?.id ?? '',
        entry.sources
          .flatMap((source) => [
            source.taskName,
            source.taskTraderName ?? '',
            source.taskMapName ?? '',
          ])
          .join(' '),
      ].join(' '),
      query,
    ),
  );
}

export interface TaskSearchResult {
  task: TaskNode;
  matchedOn: 'name' | 'trader' | 'map';
}

export function searchTasks(tasks: TaskNode[], query: string, lang: Lang): TaskSearchResult[] {
  if (!query.trim()) return tasks.slice(0, 20).map((task) => ({ task, matchedOn: 'name' }));
  const results: TaskSearchResult[] = [];
  for (const task of tasks) {
    if (matchesQuery(task.name, query)) {
      results.push({ task, matchedOn: 'name' });
      continue;
    }
    if (task.trader && matchesQuery(task.trader.name, query)) {
      results.push({ task, matchedOn: 'trader' });
      continue;
    }
    if (task.map && matchesQuery(task.map.name, query)) {
      results.push({ task, matchedOn: 'map' });
    }
  }
  return results.sort((a, b) => a.task.name.localeCompare(b.task.name, lang === 'ja' ? 'ja' : 'en'));
}

export interface TaskFlowStats {
  total: number;
  completed: number;
  availableNow: number;
}

export function computeTaskStats(graph: TaskGraph, completed: ReadonlySet<string>): TaskFlowStats {
  let completedCount = 0;
  let availableNow = 0;
  for (const task of graph.tasks) {
    if (completed.has(task.id)) {
      completedCount += 1;
      continue;
    }
    const prerequisites = graph.prerequisites.get(task.id) ?? [];
    const ready = prerequisites.every((id) => completed.has(id) || !graph.byId.has(id));
    if (ready) availableNow += 1;
  }
  return { total: graph.tasks.length, completed: completedCount, availableNow };
}

/** First useful focus target: an incomplete task whose prerequisites are done. */
export function pickDefaultTask(graph: TaskGraph, completed: ReadonlySet<string>): TaskNode | null {
  for (const task of graph.tasks) {
    if (completed.has(task.id)) continue;
    const prerequisites = graph.prerequisites.get(task.id) ?? [];
    if (prerequisites.every((id) => completed.has(id) || !graph.byId.has(id))) {
      return task;
    }
  }
  return graph.tasks[0] ?? null;
}

/** Shared status rule for the prerequisite column, follow-up column and roadmap. */
export function getTaskStatus(
  graph: TaskGraph,
  task: TaskNode,
  completed: ReadonlySet<string>,
): TaskStatus {
  if (completed.has(task.id)) return 'completed';
  const prerequisites = graph.prerequisites.get(task.id) ?? [];
  const ready = prerequisites.every((id) => completed.has(id) || !graph.byId.has(id));
  return ready ? 'ready' : 'locked';
}

export interface RoadmapStep {
  taskId: string;
  name: string;
  traderName: string;
  mapName: string | null;
  minPlayerLevel: number;
  status: TaskStatus;
  /** 1-based position in dependency order (prerequisites before dependants). */
  order: number;
  isTarget: boolean;
}

/**
 * Full prerequisite chain including already-completed tasks, so the roadmap
 * can show the whole plan (completed / next / locked) rather than only what is
 * left to do. The first incomplete step in dependency order is "next".
 */
export function computeRoadmapRoute(
  graph: TaskGraph,
  targetId: string,
  completed: ReadonlySet<string>,
): RoadmapStep[] {
  const ordered: string[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (taskId: string): void => {
    if (visited.has(taskId) || visiting.has(taskId)) return;
    const node = graph.byId.get(taskId);
    if (!node) return;
    visiting.add(taskId);
    for (const requirement of node.requirements) {
      visit(requirement.taskId);
    }
    visiting.delete(taskId);
    visited.add(taskId);
    ordered.push(taskId);
  };

  visit(targetId);

  let nextAssigned = false;
  return ordered.map((taskId, index) => {
    const node = graph.byId.get(taskId);
    const isDone = completed.has(taskId);
    let status: TaskStatus;
    if (isDone) {
      status = 'completed';
    } else if (!nextAssigned) {
      status = 'ready';
      nextAssigned = true;
    } else {
      status = 'locked';
    }
    return {
      taskId,
      name: node?.name ?? taskId,
      traderName: node?.trader?.name ?? '—',
      mapName: node?.map?.name ?? null,
      minPlayerLevel: node?.minPlayerLevel ?? 0,
      status,
      order: index + 1,
      isTarget: taskId === targetId,
    };
  });
}

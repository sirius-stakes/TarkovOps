import type { TaskNode } from '../types/tarkov';

export interface LocalizedNote {
  ja: string;
  en: string;
}

/**
 * Manual wiki / Gunsmith annotation slot.
 *
 * Add entries here (or replace this module with JSON later) when a task needs
 * extra requirements that tarkov.dev does not expose: specific weapon builds,
 * Wiki caveats, quest-item quirks, trader loyalty gates, and so on.
 */
export interface TaskNoteEntry {
  /** Exact task ids from tarkov.dev, when known. */
  taskIds?: string[];
  /** Case-insensitive task name fragments (works across languages and data sources). */
  match: string[];
  requirements?: LocalizedNote[];
  notes?: LocalizedNote[];
  source?: LocalizedNote;
}

export const TASK_NOTES: TaskNoteEntry[] = [
  {
    taskIds: ['fallback-gunsmith-1'],
    match: ['gunsmith - part 1', 'ガンスミス - パート1'],
    requirements: [
      {
        ja: 'サンプル: 指定パーツ構成・必要トレーダーLL・FiR条件をここに追記します。',
        en: 'Sample: record the required build parts, trader LL and FiR conditions here.',
      },
    ],
    notes: [
      {
        ja: 'Wikiの注意点や見落としやすいMOD要件を追記するための拡張枠です。',
        en: 'Extension slot for Wiki caveats and easy-to-miss mod requirements.',
      },
    ],
    source: { ja: '手動メモ', en: 'Manual note' },
  },
];

/** Returns the first matching annotation entry, or null when none is defined. */
export function findTaskNotes(task: TaskNode): TaskNoteEntry | null {
  const name = task.name.trim().toLowerCase();
  return (
    TASK_NOTES.find((entry) => {
      if (entry.taskIds?.includes(task.id)) return true;
      return entry.match.some((fragment) => {
        const needle = fragment.trim().toLowerCase();
        return needle.length > 0 && name.includes(needle);
      });
    }) ?? null
  );
}

export function hasLocalizedNotes(values: LocalizedNote[] | undefined): values is LocalizedNote[] {
  return Array.isArray(values) && values.length > 0;
}

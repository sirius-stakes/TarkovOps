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
    match: [
      'gunsmith - part 1',
      'gunsmith part 1',
      'ガンスミス - パート1',
      'ガンスミス - part 1',
    ],
    requirements: [
      {
        ja: '指定された武器パーツ構成で納品します。必要パーツ・トレーダーLL・FiR条件はゲーム内またはWikiで確認してください。',
        en: 'Hand in the specified weapon build. Confirm the exact parts, trader LL and FiR conditions in-game or on the Wiki.',
      },
    ],
    notes: [
      {
        ja: 'この欄は手動メモ用です。データに無い細かいビルド指定や注意点を追記できます。',
        en: 'This section is a manual notes slot for build details or caveats the dataset does not expose.',
      },
    ],
    source: { ja: '手動メモ（随時追記）', en: 'Manual note (extend as needed)' },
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

import { FileText, ListChecks } from 'lucide-react';
import type { Lang, TaskNode } from '../../types/tarkov';
import {
  findTaskNotes,
  hasLocalizedNotes,
  type LocalizedNote,
} from '../../data/taskNotes';
import { text } from '../../utils/format';

interface TaskNotesPanelProps {
  task: TaskNode;
  lang: Lang;
}

function NoteList({ items, lang, tone }: { items: LocalizedNote[]; lang: Lang; tone: 'ready' | 'muted' }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item, index) => (
        <li key={`${index}-${item.en.slice(0, 16)}`} className="flex items-start gap-2 text-[13px] leading-relaxed">
          <span
            className={
              tone === 'ready'
                ? 'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber'
                : 'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full border border-muted'
            }
          />
          <span className={tone === 'ready' ? 'text-ink/90' : 'text-muted'}>{item[lang]}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Notes / requirements extension shown inside the active task detail.
 * Content lives in `src/data/taskNotes.ts` so it can be edited without
 * touching component code.
 */
export function TaskNotesPanel({ task, lang }: TaskNotesPanelProps) {
  const entry = findTaskNotes(task);
  if (!entry) return null;

  const requirements = hasLocalizedNotes(entry.requirements) ? entry.requirements : [];
  const notes = hasLocalizedNotes(entry.notes) ? entry.notes : [];
  const hasRequirements = requirements.length > 0;
  const hasNotes = notes.length > 0;
  if (!hasRequirements && !hasNotes) return null;

  return (
    <section className="rounded-md border border-line bg-panel2/30">
      <header className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-amber" />
          <h3 className="text-[13px] font-semibold text-ink">
            {text(lang, '追記メモ・要件', 'Notes & requirements')}
          </h3>
        </div>
        <span className="text-xs text-muted">
          {text(lang, '端末内メモ', 'Local notes')}
        </span>
      </header>

      <div className="grid gap-4 px-3.5 py-3 sm:grid-cols-2">
        {hasRequirements && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-soft">
              <ListChecks className="h-3.5 w-3.5" />
              {text(lang, '要件', 'Requirements')}
            </div>
            <NoteList items={requirements} lang={lang} tone="ready" />
          </div>
        )}
        {hasNotes && (
          <div className={hasRequirements ? '' : 'sm:col-span-2'}>
            <div className="mb-1.5 text-xs font-medium text-muted">
              {text(lang, 'メモ', 'Notes')}
            </div>
            <NoteList items={notes} lang={lang} tone="muted" />
          </div>
        )}
      </div>

      <footer className="border-t border-line px-3.5 py-2 text-xs text-muted">
        {entry.source?.[lang] ?? text(lang, '手動メモ', 'Manual note')}
        <span className="mx-1.5 text-muted/60">/</span>
        src/data/taskNotes.ts
      </footer>
    </section>
  );
}

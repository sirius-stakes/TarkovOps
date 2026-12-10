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
        <li key={`${index}-${item.en.slice(0, 16)}`} className="flex items-start gap-2 text-xs leading-relaxed">
          <span
            className={
              tone === 'ready'
                ? 'mt-1 h-1.5 w-1.5 shrink-0 bg-amber'
                : 'mt-1 h-1.5 w-1.5 shrink-0 border border-muted/70'
            }
          />
          <span className={tone === 'ready' ? 'text-ink/85' : 'text-muted'}>{item[lang]}</span>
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
    <section className="mt-4 border border-line bg-base/35">
      <header className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <FileText className="h-3 w-3 text-amber" />
          <span className="font-mono text-[10px] uppercase tracking-widest2 text-ink/80">
            {text(lang, '追記メモ / 要件', 'NOTES / REQUIREMENTS')}
          </span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-wider text-muted/60">
          {text(lang, 'ローカル追記', 'LOCAL NOTES')}
        </span>
      </header>

      <div className="grid gap-3 p-2.5 sm:grid-cols-2">
        {hasRequirements && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-amber/85">
              <ListChecks className="h-3 w-3" />
              {text(lang, '要件', 'REQUIREMENTS')}
            </div>
            <NoteList items={requirements} lang={lang} tone="ready" />
          </div>
        )}
        {hasNotes && (
          <div className={hasRequirements ? '' : 'sm:col-span-2'}>
            <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-muted/80">
              {text(lang, 'メモ', 'NOTES')}
            </div>
            <NoteList items={notes} lang={lang} tone="muted" />
          </div>
        )}
      </div>

      <footer className="border-t border-line px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-muted/50">
        {entry.source?.[lang] ?? text(lang, '手動メモ', 'MANUAL NOTE')}
        <span className="mx-1 text-muted/30">/</span>
        src/data/taskNotes.ts
      </footer>
    </section>
  );
}

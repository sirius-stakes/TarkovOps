import { useEffect } from 'react';
import { ShieldCheck, Store, X } from 'lucide-react';
import type { Lang } from '../../types/tarkov';
import {
  TRADER_KEYS,
  TRADER_META,
  type TraderKey,
  type TraderLevel,
  type TraderLevels,
} from '../../types/userState';
import { classNames, text } from '../../utils/format';

interface TraderSettingsDrawerProps {
  open: boolean;
  lang: Lang;
  traders: TraderLevels;
  fleaMarketUnlocked: boolean;
  onClose: () => void;
  onLevelChange: (trader: TraderKey, level: TraderLevel) => void;
  onFleaChange: (unlocked: boolean) => void;
}

const LEVELS: TraderLevel[] = [1, 2, 3, 4];

export function TraderSettingsDrawer({
  open,
  lang,
  traders,
  fleaMarketUnlocked,
  onClose,
  onLevelChange,
  onFleaChange,
}: TraderSettingsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label={text(lang, '閉じる', 'Close')}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="trader-drawer-title"
        className="relative flex h-full w-full max-w-md flex-col border-l border-line bg-panel shadow-panel"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4">
          <div>
            <h2
              id="trader-drawer-title"
              className="flex items-center gap-2 font-display text-lg font-semibold tracking-wide"
            >
              <Store className="h-4 w-4 text-amber" />
              {text(lang, 'トレーダー忠誠度', 'Trader Loyalty')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '現在の忠誠度レベル（LL）を設定すると、解放報酬の入手条件を判断しやすくなります。設定はこの端末に自動保存されます。',
                'Set your current loyalty levels to put unlock rewards in context. Settings are saved on this device automatically.',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-icon shrink-0"
            aria-label={text(lang, '閉じる', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="mb-2 text-xs font-medium text-muted">
            {text(lang, '忠誠度レベル', 'Loyalty levels')}
          </div>
          <div className="space-y-1.5">
            {TRADER_KEYS.map((key) => {
              const meta = TRADER_META[key];
              return (
                <div
                  key={key}
                  className="flex items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3 py-2.5"
                >
                  <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-base text-xs font-medium text-muted">
                    {meta.short}
                  </div>
                  <div className="min-w-0 flex-1 truncate text-sm font-medium">
                    {meta.name[lang]}
                  </div>
                  <div className="flex shrink-0 overflow-hidden rounded-md border border-line">
                    {LEVELS.map((level) => {
                      const active = traders[key] === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => onLevelChange(key, level)}
                          aria-pressed={active}
                          aria-label={`${meta.name[lang]} LL${level}`}
                          className={classNames(
                            'h-8 w-8 border-r border-line text-xs font-medium transition-colors last:border-r-0',
                            active
                              ? 'bg-amber/20 text-amber-soft'
                              : 'bg-base text-muted hover:bg-panel hover:text-ink',
                          )}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mb-2 mt-6 text-xs font-medium text-muted">
            {text(lang, 'マーケットへのアクセス', 'Market access')}
          </div>
          <button
            type="button"
            onClick={() => onFleaChange(!fleaMarketUnlocked)}
            aria-pressed={fleaMarketUnlocked}
            className={classNames(
              'flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors',
              fleaMarketUnlocked
                ? 'border-ok/40 bg-ok/5'
                : 'border-line bg-panel2/40 hover:border-ink/25',
            )}
          >
            <ShieldCheck className={classNames('h-4 w-4', fleaMarketUnlocked ? 'text-ok' : 'text-muted')} />
            <span className="flex-1">
              <span className="block text-sm font-medium">
                {text(lang, 'フリーマーケット解放', 'Flea Market unlocked')}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {text(lang, 'レベル15到達後に有効化', 'Available after reaching level 15')}
              </span>
            </span>
            <span
              className={classNames(
                'relative h-5 w-9 shrink-0 rounded-full border transition-colors',
                fleaMarketUnlocked ? 'border-ok bg-ok/20' : 'border-line bg-base',
              )}
            >
              <span
                className={classNames(
                  'absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all',
                  fleaMarketUnlocked ? 'left-[18px] bg-ok' : 'left-0.5 bg-muted',
                )}
              />
            </span>
          </button>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
          <span className="text-xs text-muted">
            {text(lang, 'LL合計', 'LL total')} {TRADER_KEYS.reduce((sum, key) => sum + traders[key], 0)} / 32
          </span>
          <button type="button" onClick={onClose} className="btn btn-amber">
            {text(lang, '閉じる', 'Close')}
          </button>
        </footer>
      </aside>
    </div>
  );
}

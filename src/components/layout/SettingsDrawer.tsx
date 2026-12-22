import { useEffect } from 'react';
import {
  ChevronRight,
  Database,
  FileJson,
  Languages,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { Lang, TaskDataset, ThemeMode } from '../../types/tarkov';
import { TRADER_KEYS, type TraderLevels } from '../../types/userState';
import { classNames, dataSourceLabel, formatAge, formatDateTime, text } from '../../utils/format';

interface SettingsDrawerProps {
  open: boolean;
  lang: Lang;
  theme: ThemeMode;
  dataset: TaskDataset | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  traders: TraderLevels;
  onClose: () => void;
  onLangChange: (lang: Lang) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onSync: () => void;
  onOpenSyncInfo: () => void;
  onOpenTraders: () => void;
  onOpenProfile: () => void;
}

export function SettingsDrawer({
  open,
  lang,
  theme,
  dataset,
  loading,
  syncing,
  error,
  traders,
  onClose,
  onLangChange,
  onThemeChange,
  onSync,
  onOpenSyncInfo,
  onOpenTraders,
  onOpenProfile,
}: SettingsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const busy = loading || syncing;
  const source = dataset?.source ?? null;
  const statusColor = busy
    ? 'bg-amber animate-pulse'
    : error || source === 'fallback'
      ? 'bg-danger'
      : source === 'cache'
        ? 'bg-info'
        : source === 'static'
          ? 'bg-amber'
          : 'bg-ok';
  const statusText = busy
    ? text(lang, '更新中', 'Updating')
    : source
      ? dataSourceLabel(source, lang)
      : text(lang, '未接続', 'No data');

  const llValues = TRADER_KEYS.map((key) => traders[key]);
  const llUniform = new Set(llValues).size === 1;
  const llSummary = llUniform
    ? `${llValues[0]}×${llValues.length}`
    : `${Math.min(...llValues)}–${Math.max(...llValues)}`;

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
        aria-labelledby="settings-drawer-title"
        className="relative flex h-full w-full max-w-md flex-col border-l border-line bg-panel shadow-panel"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4">
          <div>
            <h2
              id="settings-drawer-title"
              className="flex items-center gap-2 font-display text-lg font-semibold tracking-wide"
            >
              <Settings className="h-4 w-4 text-amber" />
              {text(lang, '設定', 'Settings')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '表示・データ同期・トレーダーLL・プロフィールJSONをここから操作します。',
                'Display, data sync, trader loyalty and profile JSON live here.',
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

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4">
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted">
              {text(lang, '表示', 'Display')}
            </h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  <Languages className="h-4 w-4 text-muted" />
                  {text(lang, '言語', 'Language')}
                </span>
                <div
                  className="flex h-8 items-center rounded-md border border-line bg-base p-0.5"
                  role="group"
                  aria-label={text(lang, '言語切替', 'Language')}
                >
                  {(['ja', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onLangChange(code)}
                      aria-pressed={lang === code}
                      className={classNames(
                        'h-full rounded px-2.5 text-xs font-medium transition-colors',
                        lang === code
                          ? 'bg-amber/15 text-amber-soft'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      {code === 'ja' ? '日本語' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  {theme === 'dark' ? (
                    <Moon className="h-4 w-4 text-muted" />
                  ) : (
                    <Sun className="h-4 w-4 text-muted" />
                  )}
                  {text(lang, 'テーマ', 'Theme')}
                </span>
                <div
                  className="flex h-8 items-center rounded-md border border-line bg-base p-0.5"
                  role="group"
                  aria-label={text(lang, 'テーマ切替', 'Theme')}
                >
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onThemeChange(mode)}
                      aria-pressed={theme === mode}
                      className={classNames(
                        'inline-flex h-full items-center gap-1 rounded px-2 text-xs font-medium transition-colors',
                        theme === mode
                          ? 'bg-amber/15 text-amber-soft'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      {mode === 'dark' ? (
                        <Moon className="h-3 w-3" />
                      ) : (
                        <Sun className="h-3 w-3" />
                      )}
                      {text(lang, mode === 'dark' ? 'ダーク' : 'ライト', mode === 'dark' ? 'Dark' : 'Light')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted">
              {text(lang, 'データ同期', 'Data sync')}
            </h3>
            <div className="space-y-2.5 rounded-lg border border-line bg-panel2/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    <span
                      className={classNames(
                        'inline-block h-2 w-2 shrink-0 rounded-full',
                        statusColor,
                      )}
                    />
                    <span className="truncate">{statusText}</span>
                  </div>
                  <div className="mt-1 text-xs leading-relaxed text-muted">
                    {dataset
                      ? dataset.source === 'fallback'
                        ? text(lang, '同梱フォールバックを使用中', 'Using bundled fallback')
                        : `${text(lang, '最終更新', 'Last update')}: ${formatDateTime(dataset.fetchedAt, lang)} · ${formatAge(dataset.fetchedAt, lang)}`
                      : text(lang, 'データを読み込んでいません', 'No dataset loaded')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSync}
                  disabled={busy}
                  className="btn btn-amber h-8 shrink-0 gap-1.5 px-2.5 py-0 text-xs"
                >
                  <RefreshCw className={classNames('h-3.5 w-3.5', busy && 'animate-spin')} />
                  {text(lang, '今すぐ同期', 'Sync now')}
                </button>
              </div>
              {error && (
                <p className="rounded-md border border-danger/30 bg-danger/10 px-2.5 py-2 text-xs leading-relaxed text-danger">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={onOpenSyncInfo}
                className="btn h-8 w-full justify-between px-2.5 py-0 text-xs"
              >
                <span className="flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-muted" />
                  {text(lang, '同期の詳細', 'Sync details')}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted" />
              </button>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted">
              {text(lang, 'トレーダー', 'Traders')}
            </h3>
            <button
              type="button"
              onClick={onOpenTraders}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3 py-3 text-left transition-colors hover:border-amber/40 hover:bg-panel2"
            >
              <Users className="h-4 w-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">
                  {text(lang, 'トレーダーLL設定', 'Trader loyalty levels')}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {text(lang, '現在', 'Current')}: LL {llSummary}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </button>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted">
              {text(lang, 'プロフィール', 'Profile')}
            </h3>
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-panel2/40 px-3 py-3 text-left transition-colors hover:border-amber/40 hover:bg-panel2"
            >
              <FileJson className="h-4 w-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">
                  {text(lang, 'JSONの保存・復元', 'JSON export / import')}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {text(
                    lang,
                    '完了状況・お気に入り・設定を書き出し／読み込み',
                    'Export or import progress, favorites and settings',
                  )}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </button>
          </section>
        </div>

        <footer className="border-t border-line px-4 py-3">
          <button type="button" onClick={onClose} className="btn w-full">
            {text(lang, '閉じる', 'Close')}
          </button>
        </footer>
      </aside>
    </div>
  );
}

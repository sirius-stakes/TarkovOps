import { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  RefreshCw,
  Server,
  X,
} from 'lucide-react';
import type { Lang, TaskDataset } from '../../types/tarkov';
import { API_ENDPOINT, CACHE_TTL_MS, type CacheSummary } from '../../services/tarkovApi';
import type { CacheState } from '../../hooks/useTarkovData';
import { classNames, dataSourceLabel, formatAge, formatDateTime, text } from '../../utils/format';

interface DataSyncModalProps {
  open: boolean;
  lang: Lang;
  dataset: TaskDataset | null;
  loading: boolean;
  syncing: boolean;
  cacheState: CacheState;
  error: string | null;
  summaries: Partial<Record<Lang, CacheSummary>>;
  onClose: () => void;
  onSync: () => void;
}

function cacheStateLabel(state: CacheState, lang: Lang): string {
  switch (state) {
    case 'fresh':
      return text(lang, 'キャッシュ有効（24時間以内）', 'Cache valid (within 24h)');
    case 'stale':
      return text(lang, 'キャッシュ期限切れ / 古いデータを表示中', 'Cache expired / showing stale data');
    case 'bypassed':
      return text(lang, '手動同期で更新済み', 'Refreshed via manual sync');
    case 'static':
      return text(lang, '同梱の静的JSONを使用中', 'Using bundled static JSON');
    case 'missing':
      return text(lang, 'キャッシュなし', 'No cache available');
  }
}

export function DataSyncModal({
  open,
  lang,
  dataset,
  loading,
  syncing,
  cacheState,
  error,
  summaries,
  onClose,
  onSync,
}: DataSyncModalProps) {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-3 py-6">
      <button
        type="button"
        aria-label={text(lang, '閉じる', 'Close')}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
        className="panel relative flex max-h-full w-full max-w-xl flex-col overflow-hidden"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4">
          <div>
            <h2
              id="sync-modal-title"
              className="flex items-center gap-2 font-display text-lg font-semibold tracking-wide"
            >
              <Database className="h-4 w-4 text-amber" />
              {text(lang, 'データ同期', 'Data Sync')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {text(
                lang,
                'タスク・アイテム・物々交換データの取得元とキャッシュ状態を確認します。',
                'Check where task, item and barter data comes from and the current cache state.',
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

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-line bg-panel2/40 p-3">
              <div className="text-xs text-muted">{text(lang, '取得元', 'Source')}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-ink">
                <span
                  className={classNames(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    dataset?.source === 'network'
                      ? 'bg-ok'
                      : dataset?.source === 'cache'
                        ? 'bg-info'
                        : dataset?.source === 'static'
                          ? 'bg-amber'
                          : dataset?.source === 'fallback'
                            ? 'bg-danger'
                            : 'bg-muted',
                  )}
                />
                <span className="truncate">{dataset ? dataSourceLabel(dataset.source, lang) : '—'}</span>
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 p-3">
              <div className="text-xs text-muted">{text(lang, '最終更新', 'Last update')}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-ink">
                <Clock className="h-3 w-3 shrink-0 text-muted" />
                <span className="truncate">
                  {formatDateTime(dataset?.source === 'fallback' ? null : (dataset?.fetchedAt ?? null), lang)}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {dataset?.source === 'fallback' ? '—' : formatAge(dataset?.fetchedAt ?? null, lang)}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 p-3">
              <div className="text-xs text-muted">{text(lang, '件数', 'Records')}</div>
              <div className="mt-1.5 font-mono text-xs font-medium text-ink">
                {dataset
                  ? `${dataset.tasks.length} / ${dataset.items.length} / ${dataset.barters.length}`
                  : '—'}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {text(lang, 'タスク / アイテム / 交換', 'Tasks / items / barters')}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 p-3">
              <div className="text-xs text-muted">{text(lang, 'キャッシュ保持', 'Cache TTL')}</div>
              <div className="mt-1.5 font-mono text-xs font-medium text-ink">
                {CACHE_TTL_MS / 3_600_000} H
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {text(lang, '24時間有効', 'Valid for 24h')}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-panel2/30 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <Server className="h-3.5 w-3.5 text-muted" />
              {text(lang, '取得元エンドポイント', 'Data endpoint')}
            </div>
            <div className="mt-1.5 break-all font-mono text-xs text-muted">{API_ENDPOINT}</div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '通常起動では24時間以内のキャッシュ、同梱の静的JSON、期限切れキャッシュの順に読み込みます。ライブ取得はデータがない場合か手動同期のときだけ実行します。',
                'On startup the app reads a cache younger than 24h, then bundled static JSON, then stale cache. Live fetches run only when no data exists or on manual sync.',
              )}
            </p>
            <div className="mt-1.5 text-xs text-muted">
              tasks / items / barters / ammo {'{ja,en}'}.json · npm run fetch-data
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['ja', 'en'] as const).map((code) => {
              const summary = summaries[code];
              return (
                <div key={code} className="rounded-lg border border-line px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                      {code === 'ja'
                        ? text(lang, '日本語キャッシュ', 'Japanese cache')
                        : text(lang, '英語キャッシュ', 'English cache')}
                    </span>
                    {summary?.exists ? (
                      <CheckCircle2
                        className={classNames('h-3.5 w-3.5 shrink-0', summary.expired ? 'text-amber' : 'text-ok')}
                      />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-muted" />
                    )}
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {summary?.exists
                      ? `${summary.taskCount} ${text(lang, 'タスク', 'tasks')} · ${formatAge(summary.fetchedAt, lang)}`
                      : text(lang, '未保存', 'Not stored')}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-line bg-panel2/30 px-3 py-2.5">
            <span
              className={classNames(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                cacheState === 'fresh' ? 'bg-ok' : cacheState === 'missing' ? 'bg-danger' : 'bg-amber',
              )}
            />
            <div className="text-xs text-muted">{cacheStateLabel(cacheState, lang)}</div>
          </div>

          {error && (
            <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5">
              <div className="flex items-start gap-2 text-xs leading-relaxed text-danger">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            </div>
          )}

          {dataset && dataset.warnings.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">
                {text(lang, '警告', 'Warnings')} ({dataset.warnings.length})
              </div>
              <ul className="max-h-24 space-y-1 overflow-y-auto rounded-lg border border-line bg-panel2/30 p-2.5">
                {dataset.warnings.map((warning, index) => (
                  <li key={`${index}-${warning.slice(0, 12)}`} className="text-xs leading-relaxed text-muted">
                    · {warning}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
          <span className="hidden text-xs text-muted sm:block">
            {text(lang, '手動同期はキャッシュを無視して再取得します', 'Manual sync bypasses the cache')}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn">
              {text(lang, '閉じる', 'Close')}
            </button>
            <button type="button" onClick={onSync} disabled={busy} className="btn btn-amber">
              <RefreshCw className={classNames('h-4 w-4', busy && 'animate-spin')} />
              {busy ? text(lang, '同期中…', 'Syncing…') : text(lang, '今すぐ同期', 'Sync now')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

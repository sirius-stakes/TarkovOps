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
      return text(lang, 'キャッシュ期限切れ / 古いデータを表示', 'Cache expired / showing stale data');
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
        className="absolute inset-0 bg-base/80 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
        className="panel relative flex max-h-full w-full max-w-xl flex-col overflow-hidden shadow-panel"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <div className="kicker text-amber/80">DATA PIPELINE // JSON.TARKOV.DEV</div>
            <h2 id="sync-modal-title" className="mt-1 flex items-center gap-2 font-display text-lg font-semibold tracking-wide">
              <Database className="h-4 w-4 text-amber" />
              {text(lang, 'データ同期ステータス', 'Data Sync Status')}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="btn h-8 w-8 shrink-0 p-0" aria-label={text(lang, '閉じる', 'Close')}>
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, '取得元', 'SOURCE')}</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-ink">
                <span
                  className={classNames(
                    'h-1.5 w-1.5 rounded-full',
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
                {dataset ? dataSourceLabel(dataset.source, lang) : '—'}
              </div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, '最終更新', 'LAST UPDATE')}</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-ink">
                <Clock className="h-3 w-3 text-muted" />
                {formatDateTime(dataset?.source === 'fallback' ? null : (dataset?.fetchedAt ?? null), lang)}
                <span className="text-muted/60">
                  ({dataset?.source === 'fallback' ? '—' : formatAge(dataset?.fetchedAt ?? null, lang)})
                </span>
              </div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, 'タスク / アイテム / 交換', 'TASKS / ITEMS / BARTERS')}</div>
              <div className="mt-1 font-mono text-xs text-ink">
                {dataset
                  ? `${dataset.tasks.length} / ${dataset.items.length} / ${dataset.barters.length}`
                  : '—'}
              </div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, 'キャッシュ保持', 'CACHE TTL')}</div>
              <div className="mt-1 font-mono text-xs text-ink">{CACHE_TTL_MS / 3_600_000} H</div>
            </div>
          </div>

          <div className="border border-line bg-panel2/40 p-2.5">
            <div className="flex items-center gap-2">
              <Server className="h-3.5 w-3.5 text-muted" />
              <span className="font-mono text-[10px] text-muted">{API_ENDPOINT}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '通常起動は24時間以内キャッシュ、public/data の静的JSON、期限切れキャッシュの順で読み込みます。ライブ取得はデータが無い場合か手動Sync時のみです。',
                'Normal boot reads a cache younger than 24h, then bundled public/data JSON, then stale cache. Live data is fetched only when no data exists or on a manual sync.',
              )}
            </p>
            <div className="mt-1 font-mono text-[9px] uppercase tracking-wider text-muted/55">
              tasks / items / barters / ammo {'{ja,en}'}.json · npm run fetch-data
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['ja', 'en'] as const).map((code) => {
              const summary = summaries[code];
              return (
                <div key={code} className="border border-line px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                      {code === 'ja'
                        ? text(lang, '日本語キャッシュ', 'JP CACHE')
                        : text(lang, '英語キャッシュ', 'EN CACHE')}
                    </span>
                    {summary?.exists ? (
                      <CheckCircle2 className={classNames('h-3.5 w-3.5', summary.expired ? 'text-amber' : 'text-ok')} />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-muted/50" />
                    )}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-muted/80">
                    {summary?.exists
                      ? `${summary.taskCount} tasks · ${formatAge(summary.fetchedAt, lang)}`
                      : text(lang, '未保存', 'not stored')}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-start gap-2 border border-line bg-base/40 px-2.5 py-2">
            <span
              className={classNames(
                'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                cacheState === 'fresh' ? 'bg-ok' : cacheState === 'missing' ? 'bg-danger' : 'bg-amber',
              )}
            />
            <div className="text-xs text-muted">{cacheStateLabel(cacheState, lang)}</div>
          </div>

          {error && (
            <div className="border border-danger/40 bg-danger/10 px-2.5 py-2">
              <div className="flex items-start gap-2 text-xs text-danger">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="leading-relaxed">{error}</span>
              </div>
            </div>
          )}

          {dataset && dataset.warnings.length > 0 && (
            <div className="space-y-1">
              <div className="kicker">{text(lang, '警告', 'WARNINGS')} ({dataset.warnings.length})</div>
              <ul className="max-h-24 space-y-1 overflow-y-auto border border-line bg-base/40 p-2">
                {dataset.warnings.map((warning, index) => (
                  <li key={`${index}-${warning.slice(0, 12)}`} className="font-mono text-[10px] leading-relaxed text-muted/80">
                    · {warning}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
          <span className="hidden font-mono text-[10px] text-muted/60 sm:block">
            {text(lang, '手動同期はキャッシュを無視します', 'Manual sync bypasses the cache')}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn">
              {text(lang, '閉じる', 'CLOSE')}
            </button>
            <button type="button" onClick={onSync} disabled={busy} className="btn btn-amber">
              <RefreshCw className={classNames('h-3.5 w-3.5', busy && 'animate-spin')} />
              {busy ? text(lang, '同期中…', 'SYNCING…') : text(lang, '今すぐ同期', 'SYNC NOW')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

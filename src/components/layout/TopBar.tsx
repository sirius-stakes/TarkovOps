import {
  Crosshair,
  Database,
  Download,
  Moon,
  RefreshCw,
  Sun,
  Users,
} from 'lucide-react';
import type { Lang, TaskDataset, ThemeMode } from '../../types/tarkov';
import type { TraderLevels } from '../../types/userState';
import { TRADER_KEYS } from '../../types/userState';
import { classNames, dataSourceLabel, formatAge, formatDateTime, text } from '../../utils/format';

export type AppTab = 'taskFlow' | 'loadout' | 'intel';

interface TabDefinition {
  id: AppTab;
  ja: string;
  en: string;
  planned?: boolean;
}

const TABS: TabDefinition[] = [
  { id: 'taskFlow', ja: 'タスクフロー', en: 'Task Flow' },
  { id: 'loadout', ja: 'ロードアウト', en: 'Loadout', planned: true },
  { id: 'intel', ja: 'スポーン情報', en: 'Spawn & Intel', planned: true },
];

interface TopBarProps {
  lang: Lang;
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  dataset: TaskDataset | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  onSync: () => void;
  onOpenSyncInfo: () => void;
  onOpenTraders: () => void;
  onOpenProfile: () => void;
  onLangChange: (lang: Lang) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  traders: TraderLevels;
}

export function TopBar({
  lang,
  activeTab,
  onTabChange,
  dataset,
  loading,
  syncing,
  error,
  onSync,
  onOpenSyncInfo,
  onOpenTraders,
  onOpenProfile,
  onLangChange,
  theme,
  onToggleTheme,
  traders,
}: TopBarProps) {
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
  const llDetail = TRADER_KEYS.map((key) => `${key.toUpperCase()} ${traders[key]}`).join(' / ');

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-base/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:px-6">
        {/* Brand + data status */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber/40 bg-amber/10 text-amber">
            <Crosshair className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-semibold leading-tight tracking-wide text-ink">
              TarkovOps
            </div>
            <div className="mt-0.5 flex max-w-full items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenSyncInfo}
                className="group flex max-w-full items-center gap-1.5 text-left text-xs text-muted transition-colors hover:text-ink"
                title={
                  dataset && dataset.source !== 'fallback'
                    ? `${text(lang, '最終更新', 'Last update')}: ${formatDateTime(dataset.fetchedAt, lang)} / ${text(lang, 'データ同期の詳細', 'sync details')}`
                    : text(lang, 'データ同期の詳細', 'Data sync details')
                }
              >
                <span className={classNames('inline-block h-1.5 w-1.5 shrink-0 rounded-full', statusColor)} />
                <span className="truncate">{statusText}</span>
                <span className="shrink-0 text-muted">
                  {dataset
                    ? `· ${formatAge(dataset.source === 'fallback' ? null : dataset.fetchedAt, lang)}`
                    : ''}
                </span>
                <Database className="h-3 w-3 shrink-0 text-muted transition-colors group-hover:text-amber" />
              </button>
              <button
                type="button"
                onClick={onSync}
                disabled={busy}
                aria-label={text(lang, '今すぐデータ更新', 'Sync now')}
                title={text(lang, '今すぐデータ更新（キャッシュを無視）', 'Sync now (bypass cache)')}
                className="shrink-0 text-muted transition-colors hover:text-amber disabled:opacity-50"
              >
                <RefreshCw className={classNames('h-3 w-3', busy && 'animate-spin')} />
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <nav
          aria-label={text(lang, 'メインナビゲーション', 'Primary')}
          className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-lg border border-line bg-panel p-1 scrollbar-none lg:order-none lg:w-auto"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={classNames(
                  'flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-panel2 text-ink shadow-sm'
                    : 'text-muted hover:bg-panel2/60 hover:text-ink',
                )}
              >
                <span className="whitespace-nowrap">{tab[lang === 'ja' ? 'ja' : 'en']}</span>
                {tab.planned && (
                  <span className="hidden rounded border border-line px-1.5 py-0.5 text-xs leading-none text-muted sm:inline">
                    {text(lang, '準備中', 'Soon')}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="ml-auto flex items-center gap-1.5 lg:ml-0 lg:justify-end">
          <button
            type="button"
            onClick={onOpenTraders}
            className="btn h-9 gap-1.5 px-2.5 py-0"
            title={`${text(lang, 'トレーダーLL設定', 'Trader loyalty levels')}: ${llDetail}`}
          >
            <Users className="h-4 w-4 text-muted" />
            <span className="hidden sm:inline">{text(lang, 'トレーダー', 'Traders')}</span>
            <span className="text-xs text-amber-soft">LL {llSummary}</span>
          </button>

          <div
            className="flex h-9 items-center rounded-md border border-line bg-panel p-0.5"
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

          <button
            type="button"
            onClick={onToggleTheme}
            className="btn btn-ghost btn-icon"
            aria-label={
              theme === 'dark'
                ? text(lang, 'ライトテーマに切り替え', 'Switch to light theme')
                : text(lang, 'ダークテーマに切り替え', 'Switch to dark theme')
            }
            title={
              theme === 'dark'
                ? text(lang, 'ライトテーマ', 'Light theme')
                : text(lang, 'ダークテーマ', 'Dark theme')
            }
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="btn h-9 gap-1.5 px-2.5 py-0"
            title={text(lang, 'プロフィールJSONの入出力', 'Profile JSON export / import')}
          >
            <Download className="h-4 w-4 text-muted" />
            <span className="hidden md:inline">{text(lang, 'JSON', 'JSON')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

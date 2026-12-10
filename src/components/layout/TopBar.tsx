import {
  Crosshair,
  Database,
  Download,
  Languages,
  Moon,
  RefreshCw,
  Sun,
  Users,
} from 'lucide-react';
import type { Lang, TaskDataset, ThemeMode } from '../../types/tarkov';
import type { TraderLevels } from '../../types/userState';
import { TRADER_KEYS } from '../../types/userState';
import { classNames, dataSourceLabel, formatAge, formatDateTime } from '../../utils/format';

export type AppTab = 'taskFlow' | 'loadout' | 'intel';

interface TabDefinition {
  id: AppTab;
  index: string;
  ja: string;
  en: string;
  phase: string;
}

const TABS: TabDefinition[] = [
  { id: 'taskFlow', index: '01', ja: 'タスクフロー', en: 'TASK FLOW', phase: 'P1' },
  { id: 'loadout', index: '02', ja: 'ロードアウト', en: 'LOADOUT BUILDER', phase: 'P2' },
  { id: 'intel', index: '03', ja: 'スポーン情報', en: 'SPAWN & INTEL', phase: 'P3' },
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
    ? lang === 'ja'
      ? '通信中'
      : 'FETCHING'
    : source
      ? dataSourceLabel(source, lang)
      : lang === 'ja'
        ? '未接続'
        : 'NO DATA';

  const llValues = TRADER_KEYS.map((key) => traders[key]);
  const llUniform = new Set(llValues).size === 1;
  const llSummary = llUniform
    ? `${llValues[0]}×${llValues.length}`
    : `${Math.min(...llValues)}–${Math.max(...llValues)}`;
  const llDetail = TRADER_KEYS.map((key) => `${key.toUpperCase()} ${traders[key]}`).join(' / ');

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-base/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-3 px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4 lg:px-5">
        {/* Brand + data status */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center border border-amber/50 bg-amber/10">
            <Crosshair className="h-5 w-5 text-amber" strokeWidth={1.8} />
            <span className="absolute -right-px -top-px h-1.5 w-1.5 bg-amber" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-base font-bold tracking-[0.22em] text-ink">
                TARKOV OPS
              </span>
              <span className="hidden font-mono text-[9px] tracking-widest2 text-muted/70 sm:inline">
                v0.1 / P1
              </span>
            </div>
            <div className="flex max-w-full items-center gap-1">
              <button
                type="button"
                onClick={onOpenSyncInfo}
                className="group flex max-w-full items-center gap-1.5 text-left font-mono text-[10px] tracking-wider text-muted transition-colors hover:text-ink"
                title={
                  dataset && dataset.source !== 'fallback'
                    ? `${lang === 'ja' ? '最終更新' : 'Last update'}: ${formatDateTime(dataset.fetchedAt, lang)} / ${
                        lang === 'ja' ? 'データ同期の詳細' : 'sync details'
                      }`
                    : lang === 'ja'
                      ? 'データ同期の詳細'
                      : 'Data sync details'
                }
              >
                <span
                  className={classNames(
                    'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
                    statusColor,
                    busy && 'animate-pulse',
                  )}
                />
                <span className="truncate uppercase">{statusText}</span>
                <span className="text-muted/40">·</span>
                <span className="shrink-0 text-muted/70">
                  {dataset ? formatAge(dataset.source === 'fallback' ? null : dataset.fetchedAt, lang) : '—'}
                </span>
                <Database className="h-3 w-3 text-muted/50 transition-colors group-hover:text-amber" />
              </button>
              <button
                type="button"
                onClick={onSync}
                disabled={busy}
                aria-label={lang === 'ja' ? '今すぐデータ更新' : 'Sync now'}
                title={lang === 'ja' ? '今すぐデータ更新（24時間キャッシュを無視）' : 'Sync now (bypass 24h cache)'}
                className="shrink-0 text-muted transition-colors hover:text-amber disabled:opacity-50"
              >
                <RefreshCw className={classNames('h-3 w-3', busy && 'animate-spin')} />
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <nav
          aria-label="Primary"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto border border-line bg-panel p-1 scrollbar-none lg:order-none lg:w-auto"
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
                  'group flex shrink-0 items-center gap-2 border-b-2 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors sm:text-[11px]',
                  active
                    ? 'border-amber bg-panel2 text-ink'
                    : 'border-transparent text-muted hover:bg-panel2/60 hover:text-ink',
                )}
              >
                <span className={active ? 'text-amber' : 'text-muted/50'}>[{tab.index}]</span>
                <span className="whitespace-nowrap">{tab[lang === 'ja' ? 'ja' : 'en']}</span>
                <span
                  className={classNames(
                    'hidden rounded-sm border px-1 py-px text-[8px] sm:inline',
                    tab.phase === 'P1'
                      ? 'border-ok/40 text-ok'
                      : 'border-line text-muted/60',
                  )}
                >
                  {tab.phase}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="ml-auto flex items-center gap-1.5 lg:ml-0 lg:justify-end">
          <button
            type="button"
            onClick={onOpenTraders}
            className="btn h-8 gap-1.5 px-2 py-0"
            title={`${lang === 'ja' ? 'トレーダーLL設定' : 'Trader loyalty levels'}: ${llDetail}`}
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{lang === 'ja' ? 'トレーダー' : 'TRADERS'}</span>
            <span className="font-mono text-[9px] text-amber-soft">LL {llSummary}</span>
          </button>

          <div className="flex h-8 items-center rounded-sm border border-line bg-panel2 p-px">
            <span className="sr-only">{lang === 'ja' ? '言語切替' : 'Language'}</span>
            <Languages className="mx-1.5 hidden h-3.5 w-3.5 text-muted/60 sm:block" />
            {(['ja', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLangChange(code)}
                aria-pressed={lang === code}
                className={classNames(
                  'h-full px-2 font-mono text-[10px] uppercase tracking-wider transition-colors',
                  lang === code
                    ? 'bg-amber/20 text-amber-soft'
                    : 'text-muted hover:text-ink',
                )}
              >
                {code === 'ja' ? 'JP' : 'EN'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="btn h-8 w-8 px-0 py-0"
            aria-label={
              theme === 'dark'
                ? lang === 'ja'
                  ? 'ライトテーマに切り替え'
                  : 'Switch to light theme'
                : lang === 'ja'
                  ? 'ダークテーマに切り替え'
                  : 'Switch to dark theme'
            }
            title={
              theme === 'dark'
                ? lang === 'ja'
                  ? 'ライトテーマ'
                  : 'Light theme'
                : lang === 'ja'
                  ? 'ダークテーマ'
                  : 'Dark theme'
            }
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="btn h-8 gap-1.5 px-2 py-0"
            title={lang === 'ja' ? 'プロフィール JSON 入出力' : 'Profile JSON export / import'}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">JSON</span>
          </button>
        </div>
      </div>
    </header>
  );
}

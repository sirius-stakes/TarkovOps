import { Crosshair, Menu } from 'lucide-react';
import type { Lang } from '../../types/tarkov';
import { classNames, text } from '../../utils/format';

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
  onOpenSettings: () => void;
  settingsOpen: boolean;
}

export function TopBar({
  lang,
  activeTab,
  onTabChange,
  onOpenSettings,
  settingsOpen,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-base/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:px-6">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber/40 bg-amber/10 text-amber">
            <Crosshair className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="font-display text-base font-semibold leading-tight tracking-wide text-ink">
            TarkovOps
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

        {/* Menu */}
        <div className="ml-auto flex items-center lg:ml-0 lg:justify-end">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={text(lang, '設定メニューを開く', 'Open settings menu')}
            aria-expanded={settingsOpen}
            title={text(lang, '設定メニュー', 'Settings menu')}
            className="btn btn-ghost btn-icon"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
}

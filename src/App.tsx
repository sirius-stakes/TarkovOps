import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Map as MapIcon,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Lang } from './types/tarkov';
import { useUserProfile } from './hooks/useUserProfile';
import { useTarkovData } from './hooks/useTarkovData';
import { getCacheSummary, type CacheSummary } from './services/tarkovApi';
import { TopBar, type AppTab } from './components/layout/TopBar';
import { SettingsDrawer } from './components/layout/SettingsDrawer';
import { TraderSettingsDrawer } from './components/layout/TraderSettingsDrawer';
import { DataSyncModal } from './components/layout/DataSyncModal';
import { ProfileJsonModal } from './components/layout/ProfileJsonModal';
import { TaskFlowView } from './components/taskFlow/TaskFlowView';
import { dataSourceLabel, formatDateTime, text } from './utils/format';

function PhasePlaceholder({ lang, phase, titleJa, titleEn, ja, en }: {
  lang: Lang;
  phase: string;
  titleJa: string;
  titleEn: string;
  ja: string[];
  en: string[];
}) {
  return (
    <div className="panel relative overflow-hidden">
      <div className="flex flex-col items-center px-4 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-line bg-panel2">
          {phase === '02' ? (
            <Boxes className="h-5 w-5 text-amber" />
          ) : (
            <MapIcon className="h-5 w-5 text-info" />
          )}
        </div>
        <span className="mt-4 rounded-md border border-line bg-panel2 px-2 py-0.5 text-xs text-muted">
          {text(lang, '準備中', 'Coming soon')}
        </span>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-wide">
          {text(lang, titleJa, titleEn)}
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          {text(
            lang,
            'この機能は今後のアップデートで追加予定です。現在はタスクフローからタスクの依存関係と解放報酬を確認できます。',
            'This feature is planned for a future update. For now, Task Flow covers task dependencies and unlock rewards.',
          )}
        </p>
        <ul className="mt-6 grid w-full max-w-md gap-2 text-left">
          {ja.map((item, index) => (
            <li
              key={item}
              className="flex items-center gap-2.5 rounded-md border border-line bg-panel2/40 px-3 py-2 text-sm text-ink/85"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber/70" aria-hidden="true" />
              <span>{lang === 'ja' ? item : en[index]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function App() {
  const profileCtl = useUserProfile();
  const lang: Lang = profileCtl.profile.lang;
  const theme = profileCtl.profile.theme;
  const data = useTarkovData(lang);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = lang;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F4F2EC' : '#0F110E');
  }, [theme, lang]);

  const [activeTab, setActiveTab] = useState<AppTab>('taskFlow');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [traderOpen, setTraderOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [summaries, setSummaries] = useState<Partial<Record<Lang, CacheSummary>>>({});
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const dataset = data.dataset;
  const fallback = dataset?.source === 'fallback';
  const bannerMessage = data.error ?? dataset?.warnings[0] ?? null;
  const bannerKey = `${lang}:${dataset?.source ?? 'none'}:${bannerMessage ?? ''}`;

  useEffect(() => {
    setBannerDismissed(false);
  }, [bannerKey]);

  useEffect(() => {
    if (!syncOpen) return;
    let cancelled = false;
    void Promise.all([getCacheSummary('ja'), getCacheSummary('en')]).then(([ja, en]) => {
      if (cancelled) return;
      setSummaries({ ja, en });
    });
    return () => {
      cancelled = true;
    };
  }, [syncOpen, dataset?.fetchedAt, data.syncing]);

  const showBanner = !bannerDismissed && (Boolean(bannerMessage) || fallback);

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        lang={lang}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        settingsOpen={settingsOpen}
      />

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-3 py-4 lg:px-6 lg:py-5">
        {showBanner && (
          <div
            className={
              fallback
                ? 'mb-4 flex items-start gap-2.5 rounded-lg border border-amber/40 bg-amber/10 px-3.5 py-3'
                : 'mb-4 flex items-start gap-2.5 rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-3'
            }
            role="status"
          >
            <AlertTriangle
              className={fallback ? 'mt-0.5 h-4 w-4 shrink-0 text-amber' : 'mt-0.5 h-4 w-4 shrink-0 text-danger'}
            />
            <div className="min-w-0 flex-1">
              <div className={fallback ? 'text-sm font-medium text-amber-soft' : 'text-sm font-medium text-danger'}>
                {fallback
                  ? text(lang, '同梱の静的データで表示しています', 'Showing bundled static data')
                  : text(lang, 'データの更新に失敗しました', 'Data refresh failed')}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-ink/80">
                {bannerMessage ??
                  text(
                    lang,
                    'json.tarkov.dev に接続できないため、同梱データを表示しています。',
                    'json.tarkov.dev is unreachable; bundled fallback data is displayed.',
                  )}
              </p>
              <p className="mt-1 text-xs text-muted">
                {text(
                  lang,
                  '同期ボタンから再取得を試せます。更新できない場合もキャッシュまたは同梱データで動作します。',
                  'Use Sync to retry. The app keeps working from cache or bundled data if the fetch fails.',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBannerDismissed(true);
                data.dismissError();
              }}
              className="shrink-0 text-muted transition-colors hover:text-ink"
              aria-label={text(lang, '通知を閉じる', 'Dismiss notice')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeTab === 'taskFlow' ? (
          dataset ? (
            <TaskFlowView
              dataset={dataset}
              lang={lang}
              completedSet={profileCtl.completedSet}
              favoriteTaskSet={profileCtl.favoriteTaskSet}
              favoriteItemSet={profileCtl.favoriteItemSet}
              onToggleTask={profileCtl.toggleTask}
              onToggleFavoriteTask={profileCtl.toggleFavoriteTask}
              onToggleFavoriteItem={profileCtl.toggleFavoriteItem}
            />
          ) : (
            <div className="panel flex min-h-[50vh] flex-col items-center justify-center gap-3 px-4 py-10 text-center">
              <RefreshCw className="h-6 w-6 animate-spin text-amber" />
              <div className="text-sm font-medium text-ink">
                {text(lang, 'タスクデータを準備しています…', 'Preparing task data…')}
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  '静的JSONと24時間キャッシュを確認しています。',
                  'Checking bundled static JSON and the 24h cache.',
                )}
              </p>
              {data.error && (
                <p className="max-w-lg text-xs leading-relaxed text-danger">{data.error}</p>
              )}
            </div>
          )
        ) : activeTab === 'loadout' ? (
          <PhasePlaceholder
            lang={lang}
            phase="02"
            titleJa="ロードアウトビルダー"
            titleEn="Loadout Builder"
            ja={[
              'defaultPreset を土台にした武器カスタマイズ',
              '弾薬起点の最適化と購入上限計算',
              '総出撃コストと弾薬個数の試算',
            ]}
            en={['Weapon customisation from default presets', 'Ammo-first optimisation and purchase limits', 'Total raid cost and ammo count estimates']}
          />
        ) : (
          <PhasePlaceholder
            lang={lang}
            phase="03"
            titleJa="スポーン＆インテル"
            titleEn="Spawn & Intel"
            ja={[
              'Reserve / Customs / Woods の初動スポーン',
              '敵動線・警戒エリアの可視化',
              '座標ピックモード付き戦術ブリーフィング',
            ]}
            en={['Initial spawns for Reserve / Customs / Woods', 'Threat lanes and alert zones', 'Tactical briefing with coordinate picking']}
          />
        )}
      </main>

      <footer className="border-t border-line px-3 py-3 lg:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {text(lang, 'ログイン不要 · データはこの端末に保存されます', 'No login required · data stays on this device')}
          </span>
          <span>
            {dataset
              ? `${dataSourceLabel(dataset.source, lang)}${
                  dataset.source === 'fallback'
                    ? ''
                    : ` · ${formatDateTime(dataset.fetchedAt, lang)}`
                }`
              : text(lang, 'データ未接続', 'No data')}
          </span>
        </div>
      </footer>

      <SettingsDrawer
        open={settingsOpen}
        lang={lang}
        theme={theme}
        dataset={dataset}
        loading={data.loading}
        syncing={data.syncing}
        error={data.error}
        traders={profileCtl.profile.traders}
        onClose={() => setSettingsOpen(false)}
        onLangChange={profileCtl.setLang}
        onThemeChange={profileCtl.setTheme}
        onSync={() => void data.sync()}
        onOpenSyncInfo={() => {
          setSettingsOpen(false);
          setSyncOpen(true);
        }}
        onOpenTraders={() => {
          setSettingsOpen(false);
          setTraderOpen(true);
        }}
        onOpenProfile={() => {
          setSettingsOpen(false);
          setProfileOpen(true);
        }}
      />

      <TraderSettingsDrawer
        open={traderOpen}
        lang={lang}
        traders={profileCtl.profile.traders}
        fleaMarketUnlocked={profileCtl.profile.fleaMarketUnlocked}
        onClose={() => setTraderOpen(false)}
        onLevelChange={profileCtl.setTraderLevel}
        onFleaChange={profileCtl.setFleaMarketUnlocked}
      />

      <DataSyncModal
        open={syncOpen}
        lang={lang}
        dataset={dataset}
        loading={data.loading}
        syncing={data.syncing}
        cacheState={data.cacheState}
        error={data.error}
        summaries={summaries}
        onClose={() => setSyncOpen(false)}
        onSync={() => void data.sync()}
      />

      <ProfileJsonModal
        open={profileOpen}
        lang={lang}
        profile={profileCtl.profile}
        onClose={() => setProfileOpen(false)}
        onExport={profileCtl.exportProfile}
        onImport={profileCtl.importProfileFromFile}
        onReset={profileCtl.resetProfile}
      />
    </div>
  );
}

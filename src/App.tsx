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
      <div className="h-0.5 w-full bg-line" />
      <div className="flex flex-col items-center px-4 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center border border-line bg-panel2">
          {phase === '02' ? (
            <Boxes className="h-5 w-5 text-amber" />
          ) : (
            <MapIcon className="h-5 w-5 text-info" />
          )}
        </div>
        <div className="mt-4 kicker text-muted/60">PHASE {phase} // NOT YET DEPLOYED</div>
        <h2 className="mt-1 font-display text-2xl font-semibold tracking-wide">
          {text(lang, titleJa, titleEn)}
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted">
          {text(
            lang,
            `フェーズ${phase}の機能は次回実装予定です。フェーズ1ではタスクフローの基盤とデータキャッシュを提供します。`,
            `Phase ${phase} features are scheduled for a later iteration. Phase 1 delivers the task flow foundation and data cache.`,
          )}
        </p>
        <ul className="mt-5 grid w-full max-w-lg gap-1.5 text-left">
          {ja.map((item, index) => (
            <li key={item} className="flex items-center justify-between gap-3 border border-line bg-panel2/40 px-3 py-2 text-xs">
              <span className="text-muted">{lang === 'ja' ? item : en[index]}</span>
              <span className="font-mono text-[10px] text-muted/50">{lang === 'ja' ? en[index] : item}</span>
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
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F4F2EC' : '#121411');
  }, [theme, lang]);

  const [activeTab, setActiveTab] = useState<AppTab>('taskFlow');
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
        dataset={dataset}
        loading={data.loading}
        syncing={data.syncing}
        error={data.error}
        onSync={() => void data.sync()}
        onOpenSyncInfo={() => setSyncOpen(true)}
        onOpenTraders={() => setTraderOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onLangChange={profileCtl.setLang}
        theme={theme}
        onToggleTheme={profileCtl.toggleTheme}
        traders={profileCtl.profile.traders}
      />

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-3 py-3 lg:px-5 lg:py-4">
        {showBanner && (
          <div
            className={
              fallback
                ? 'mb-3 flex items-start gap-2 border border-amber/40 bg-amber/10 px-3 py-2'
                : 'mb-3 flex items-start gap-2 border border-danger/40 bg-danger/10 px-3 py-2'
            }
            role="status"
          >
            <AlertTriangle
              className={fallback ? 'mt-0.5 h-4 w-4 shrink-0 text-amber' : 'mt-0.5 h-4 w-4 shrink-0 text-danger'}
            />
            <div className="min-w-0 flex-1">
              <div
                className={
                  fallback
                    ? 'font-mono text-[10px] uppercase tracking-widest2 text-amber-soft'
                    : 'font-mono text-[10px] uppercase tracking-widest2 text-danger'
                }
              >
                {fallback
                  ? text(lang, 'STATIC FALLBACK // 静的データで稼働中', 'STATIC FALLBACK // OFFLINE DATA ACTIVE')
                  : text(lang, 'SYNC WARNING // データ更新に失敗', 'SYNC WARNING // DATA REFRESH FAILED')}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-ink/70">
                {bannerMessage ??
                  text(
                    lang,
                    'json.tarkov.dev に接続できないため、同梱データを表示しています。',
                    'json.tarkov.dev is unreachable; bundled fallback data is displayed.',
                  )}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-muted/60">
                {text(
                  lang,
                  'Syncで再取得を試行できます。キャッシュがある場合は古いデータを優先します。',
                  'Use Sync to retry. Stale cache is preferred over bundled data when available.',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBannerDismissed(true);
                data.dismissError();
              }}
              className="shrink-0 text-muted hover:text-ink"
              aria-label={text(lang, '通知を閉じる', 'Dismiss notice')}
            >
              <X className="h-3.5 w-3.5" />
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
              <div className="kicker text-amber/80">DATA LINK // INITIALIZING</div>
              <p className="text-sm text-muted">
                {text(
                  lang,
                  '静的JSONと24時間キャッシュを確認し、タスクデータを準備しています…',
                  'Checking bundled static JSON and the 24h cache to prepare task data…',
                )}
              </p>
              {data.error && (
                <p className="max-w-lg font-mono text-[10px] leading-relaxed text-danger">{data.error}</p>
              )}
            </div>
          )
        ) : activeTab === 'loadout' ? (
          <PhasePlaceholder
            lang={lang}
            phase="02"
            titleJa="ロードアウトビルダー"
            titleEn="LOADOUT BUILDER"
            ja={[
              'defaultPreset を土台にした武器カスタマイズ',
              '弾薬起点の最適化と購入上限計算',
              '総出撃コストと弾薬個数の試算',
            ]}
            en={['WEAPON PRESET', 'AMMO OPTIMIZER', 'RAID COST']}
          />
        ) : (
          <PhasePlaceholder
            lang={lang}
            phase="03"
            titleJa="スポーン＆インテル"
            titleEn="SPAWN & INTEL"
            ja={[
              'Reserve / Customs / Woods の初動スポーン',
              '敵動線・警戒エリアの可視化',
              '座標ピックモード付き戦術ブリーフィング',
            ]}
            en={['SPAWN POINTS', 'THREAT LANES', 'BRIEFING']}
          />
        )}
      </main>

      <footer className="border-t border-line/60 px-3 py-2 lg:px-5">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider text-muted/50">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3 w-3" />
            TARKOVOPS // NO LOGIN // LOCAL STORAGE PROFILE
          </span>
          <span>
            {dataset
              ? `${dataSourceLabel(dataset.source, lang)} · ${formatDateTime(dataset.source === 'fallback' ? null : dataset.fetchedAt, lang)}`
              : 'AWAITING DATA LINK'}
          </span>
        </div>
      </footer>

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

import type { DataSource, Lang } from '../types/tarkov';

export function text(lang: Lang, ja: string, en: string): string {
  return lang === 'ja' ? ja : en;
}

export function locale(lang: Lang): string {
  return lang === 'ja' ? 'ja-JP' : 'en-US';
}

export function formatDateTime(timestamp: number | null, lang: Lang): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat(locale(lang), {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString().slice(5, 16).replace('T', ' ');
  }
}

export function formatAge(timestamp: number | null, lang: Lang): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return lang === 'ja' ? '不明' : 'unknown';
  }
  const diff = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return lang === 'ja' ? 'たった今' : 'just now';
  if (minutes < 60) return lang === 'ja' ? `${minutes}分前` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return lang === 'ja' ? `${hours}時間前` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return lang === 'ja' ? `${days}日前` : `${days}d ago`;
}

export function dataSourceLabel(source: DataSource, lang: Lang): string {
  switch (source) {
    case 'network':
      return text(lang, 'ライブ取得', 'Live fetch');
    case 'cache':
      return text(lang, 'キャッシュ', 'Cached');
    case 'static':
      return text(lang, '静的データ', 'Static data');
    case 'fallback':
      return text(lang, '同梱データ', 'Bundled fallback');
  }
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

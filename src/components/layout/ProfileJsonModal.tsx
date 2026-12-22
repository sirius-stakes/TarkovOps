import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { Lang } from '../../types/tarkov';
import type { UserProfile } from '../../types/userState';
import type { ImportResult } from '../../hooks/useUserProfile';
import { classNames, text } from '../../utils/format';

interface ProfileJsonModalProps {
  open: boolean;
  lang: Lang;
  profile: UserProfile;
  onClose: () => void;
  onExport: () => { ok: boolean; error?: string };
  onImport: (file: File) => Promise<ImportResult>;
  onReset: () => void;
}

type Banner = { kind: 'ok' | 'error'; message: string } | null;

export function ProfileJsonModal({
  open,
  lang,
  profile,
  onClose,
  onExport,
  onImport,
  onReset,
}: ProfileJsonModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) {
      setBanner(null);
      setConfirmReset(false);
      setImporting(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleExport = () => {
    const result = onExport();
    setBanner(
      result.ok
        ? { kind: 'ok', message: text(lang, 'JSONをダウンロードしました。', 'Profile JSON downloaded.') }
        : { kind: 'error', message: result.error ?? 'Export failed.' },
    );
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setImporting(true);
    setBanner(null);
    const result = await onImport(file);
    setImporting(false);
    if (result.ok) {
      setBanner({
        kind: 'ok',
        message: text(lang, 'プロフィールを読み込みました。', 'Profile imported successfully.'),
      });
    } else {
      setBanner({
        kind: 'error',
        message: `${text(lang, 'インポートに失敗しました: ', 'Import failed: ')}${result.error ?? ''}`,
      });
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    onReset();
    setConfirmReset(false);
    setBanner({
      kind: 'ok',
      message: text(
        lang,
        'プロフィールを初期化しました（言語は日本語に戻ります）。',
        'Profile reset to defaults (language returns to Japanese).',
      ),
    });
  };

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
        aria-labelledby="profile-modal-title"
        className="panel relative flex max-h-full w-full max-w-lg flex-col overflow-hidden"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-4">
          <div>
            <h2
              id="profile-modal-title"
              className="flex items-center gap-2 font-display text-lg font-semibold tracking-wide"
            >
              <FileJson className="h-4 w-4 text-amber" />
              {text(lang, 'プロフィールの入出力', 'Profile Import / Export')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '完了タスク・お気に入り・テーマ・トレーダーLL・言語設定をJSONでバックアップまたは共有できます。',
                'Back up or share completed tasks, favorites, theme, trader levels and language settings as JSON.',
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

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
              <div className="text-xs text-muted">{text(lang, '完了', 'Completed')}</div>
              <div className="mt-1 font-mono text-base font-semibold text-ok">
                {profile.completedTaskIds.length}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
              <div className="text-xs text-muted">{text(lang, 'お気に入り', 'Favorites')}</div>
              <div className="mt-1 font-mono text-base font-semibold text-amber-soft">
                {profile.favoriteTaskIds.length + profile.favoriteItemIds.length}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
              <div className="text-xs text-muted">{text(lang, '言語', 'Language')}</div>
              <div className="mt-1 font-mono text-base font-semibold uppercase text-ink">{profile.lang}</div>
            </div>
            <div className="rounded-lg border border-line bg-panel2/40 px-3 py-2.5">
              <div className="text-xs text-muted">{text(lang, 'テーマ', 'Theme')}</div>
              <div className="mt-1 font-mono text-base font-semibold capitalize text-ink">{profile.theme}</div>
            </div>
          </div>

          <section className="rounded-lg border border-line">
            <div className="border-b border-line bg-panel2/40 px-3.5 py-2.5 text-[13px] font-semibold text-ink">
              {text(lang, 'エクスポート', 'Export')}
            </div>
            <div className="space-y-2.5 px-3.5 py-3">
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  '現在の状態を tarkovops-profile-YYYYMMDD.json として保存します。',
                  'Save the current state as tarkovops-profile-YYYYMMDD.json.',
                )}
              </p>
              <button type="button" onClick={handleExport} className="btn btn-amber w-full">
                <Download className="h-4 w-4" />
                {text(lang, 'JSONをエクスポート', 'Export JSON')}
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-line">
            <div className="border-b border-line bg-panel2/40 px-3.5 py-2.5 text-[13px] font-semibold text-ink">
              {text(lang, 'インポート', 'Import')}
            </div>
            <div className="space-y-2.5 px-3.5 py-3">
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  'エクスポートしたJSONを読み込みます。不正な値は安全な既定値に補正されます。',
                  'Load an exported JSON file. Invalid values are clamped to safe defaults.',
                )}
              </p>
              <input
                ref={inputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0] ?? null);
                }}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={importing}
                className="btn w-full"
              >
                <Upload className={classNames('h-4 w-4', importing && 'animate-pulse')} />
                {importing
                  ? text(lang, '読み込み中…', 'Importing…')
                  : text(lang, 'JSONファイルを選択', 'Select JSON file')}
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-line">
            <div className="border-b border-line bg-panel2/40 px-3.5 py-2.5 text-[13px] font-semibold text-ink">
              {text(lang, '初期化', 'Reset')}
            </div>
            <div className="space-y-2.5 px-3.5 py-3">
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  '完了タスク・LL・言語設定をすべて初期状態に戻します。この操作は取り消せません。',
                  'Reset completed tasks, loyalty levels and language to defaults. This cannot be undone.',
                )}
              </p>
              <button
                type="button"
                onClick={handleReset}
                className={classNames('btn w-full', confirmReset ? 'btn-danger' : '')}
              >
                <RotateCcw className="h-4 w-4" />
                {confirmReset
                  ? text(lang, 'もう一度押してリセットを実行', 'Press again to confirm reset')
                  : text(lang, 'プロフィールをリセット', 'Reset profile')}
              </button>
            </div>
          </section>

          {banner && (
            <div
              className={classNames(
                'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed',
                banner.kind === 'ok'
                  ? 'border-ok/40 bg-ok/10 text-ok'
                  : 'border-danger/40 bg-danger/10 text-danger',
              )}
            >
              {banner.kind === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{banner.message}</span>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-line px-4 py-3">
          <span className="font-mono text-xs text-muted">tarkov_ops_profile_v1</span>
          <button type="button" onClick={onClose} className="btn">
            {text(lang, '閉じる', 'Close')}
          </button>
        </footer>
      </div>
    </div>
  );
}

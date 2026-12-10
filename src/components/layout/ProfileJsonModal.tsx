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
        message: `${text(lang, 'インポート失敗: ', 'Import failed: ')}${result.error ?? ''}`,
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
        className="absolute inset-0 bg-base/80 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        className="panel relative flex max-h-full w-full max-w-lg flex-col overflow-hidden shadow-panel"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <div className="kicker text-amber/80">LOCAL STATE // JSON</div>
            <h2 id="profile-modal-title" className="mt-1 flex items-center gap-2 font-display text-lg font-semibold tracking-wide">
              <FileJson className="h-4 w-4 text-amber" />
              {text(lang, 'プロフィール入出力', 'Profile Import / Export')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {text(
                lang,
                '完了タスク・お気に入り・テーマ・トレーダーLL・言語設定をJSONでバックアップ／共有できます。',
                'Back up or share completed tasks, favorites, theme, trader levels and language settings as JSON.',
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn h-8 w-8 shrink-0 p-0" aria-label={text(lang, '閉じる', 'Close')}>
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, '完了', 'COMPLETED')}</div>
              <div className="mt-1 font-mono text-sm text-ok">{profile.completedTaskIds.length}</div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, 'お気に入り', 'FAVORITES')}</div>
              <div className="mt-1 font-mono text-sm text-amber-soft">
                {profile.favoriteTaskIds.length + profile.favoriteItemIds.length}
              </div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, '言語', 'LANG')}</div>
              <div className="mt-1 font-mono text-sm uppercase text-ink">{profile.lang}</div>
            </div>
            <div className="border border-line bg-panel2/60 p-2.5">
              <div className="kicker">{text(lang, 'テーマ', 'THEME')}</div>
              <div className="mt-1 font-mono text-sm uppercase text-ink">{profile.theme}</div>
            </div>
          </div>

          <section className="border border-line">
            <div className="border-b border-line bg-panel2/60 px-3 py-2">
              <div className="kicker">EXPORT</div>
            </div>
            <div className="space-y-2 px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  '現在の状態を tarkovops-profile-YYYYMMDD.json として保存します。',
                  'Save the current state as tarkovops-profile-YYYYMMDD.json.',
                )}
              </p>
              <button type="button" onClick={handleExport} className="btn btn-amber w-full">
                <Download className="h-3.5 w-3.5" />
                {text(lang, 'JSONエクスポート', 'EXPORT JSON')}
              </button>
            </div>
          </section>

          <section className="border border-line">
            <div className="border-b border-line bg-panel2/60 px-3 py-2">
              <div className="kicker">IMPORT</div>
            </div>
            <div className="space-y-2 px-3 py-2.5">
              <p className="text-xs leading-relaxed text-muted">
                {text(
                  lang,
                  'エクスポートしたJSONを読み込みます。不正な値は既定値に補正されます。',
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
                <Upload className={classNames('h-3.5 w-3.5', importing && 'animate-pulse')} />
                {importing
                  ? text(lang, '読み込み中…', 'IMPORTING…')
                  : text(lang, 'JSONファイルを選択', 'SELECT JSON FILE')}
              </button>
            </div>
          </section>

          <section className="border border-line">
            <div className="border-b border-line bg-panel2/60 px-3 py-2">
              <div className="kicker">RESET</div>
            </div>
            <div className="space-y-2 px-3 py-2.5">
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
                <RotateCcw className="h-3.5 w-3.5" />
                {confirmReset
                  ? text(lang, 'もう一度押してリセット実行', 'PRESS AGAIN TO CONFIRM RESET')
                  : text(lang, 'プロフィールをリセット', 'RESET PROFILE')}
              </button>
            </div>
          </section>

          {banner && (
            <div
              className={classNames(
                'flex items-start gap-2 border px-2.5 py-2 text-xs leading-relaxed',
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
          <span className="font-mono text-[10px] text-muted/60">tarkov_ops_profile_v1</span>
          <button type="button" onClick={onClose} className="btn">
            {text(lang, '閉じる', 'CLOSE')}
          </button>
        </footer>
      </div>
    </div>
  );
}

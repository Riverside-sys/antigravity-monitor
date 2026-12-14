import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderCog,
  RotateCcw,
  X,
} from 'lucide-react';
import { useI18n, type MessageKey } from '../i18n';
import type { DataSourceConfig } from '../types';

interface DataDirModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: DataSourceConfig | null;
  onSave: (customDataRoot: string) => Promise<void>;
}

const SOURCE_LABEL_KEYS: Record<DataSourceConfig['source'], MessageKey> = {
  config: 'dataDir.sourceConfig',
  env: 'dataDir.sourceEnv',
  default: 'dataDir.sourceDefault',
};

export function DataDirModal({
  isOpen,
  onClose,
  config,
  onSave,
}: DataDirModalProps) {
  const { t } = useI18n();
  const [inputPath, setInputPath] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setInputPath(config?.customDataRoot ?? '');
    setErrorMsg(null);
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (nextPath: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(nextPath);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('dataDir.errSaveFailed')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-dir-modal-title"
        className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white shadow-[0_24px_48px_rgba(15,23,42,0.16)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
              <FolderCog className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="data-dir-modal-title"
                className="text-base font-semibold text-gray-900"
              >
                {t('dataDir.title')}
              </h2>
              <p className="text-xs text-gray-500">{t('dataDir.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-6 py-5">
          {/* 当前生效目录状态卡片 */}
          {config && (
            <div className="rounded-xl border border-gray-200/80 bg-[#F7F8FA] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-gray-500">
                  {t('dataDir.activeDir')}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-600 shadow-2xs">
                  {t(SOURCE_LABEL_KEYS[config.source])}
                </span>
              </div>
              <div className="mt-1.5 break-all font-mono text-[12px] text-gray-900">
                {config.effectiveDataRoot}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                {config.exists && config.hasBrainDir ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">
                      {t('dataDir.brainDetected')}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-amber-700">
                      {config.exists
                        ? t('dataDir.brainMissing')
                        : t('dataDir.dirMissing')}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 自定义目录输入 */}
          <div>
            <label
              htmlFor="custom-data-root-input"
              className="block text-xs font-medium text-gray-700"
            >
              {t('dataDir.inputLabel')}
            </label>
            <input
              id="custom-data-root-input"
              type="text"
              value={inputPath}
              onChange={(e) => setInputPath(e.target.value)}
              placeholder={
                config?.defaultDataRoot || '~/.gemini/antigravity'
              }
              className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 font-mono text-xs text-gray-900 transition-colors focus:border-blue-500 focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-gray-400">
              {t('dataDir.inputHint')}
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            onClick={() => void handleSubmit('')}
            disabled={saving || !config?.customDataRoot}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('dataDir.resetDefault')}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100"
            >
              {t('dataDir.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit(inputPath)}
              disabled={saving}
              className="cursor-pointer rounded-full bg-[#111827] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-black disabled:opacity-50"
            >
              {saving ? t('dataDir.saving') : t('dataDir.saveRescan')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

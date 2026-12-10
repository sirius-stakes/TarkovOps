import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataLoadResult, Lang, TaskDataset } from '../types/tarkov';
import { loadTarkovData, syncTarkovData } from '../services/tarkovApi';

export type CacheState = DataLoadResult['cacheState'];

export interface TarkovDataState {
  dataset: TaskDataset | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  cacheState: CacheState;
}

export function useTarkovData(lang: Lang) {
  const [state, setState] = useState<TarkovDataState>({
    dataset: null,
    loading: true,
    syncing: false,
    error: null,
    cacheState: 'missing',
  });
  const langRef = useRef(lang);
  langRef.current = lang;

  const applyResult = useCallback((result: DataLoadResult) => {
    setState({
      dataset: result.dataset,
      loading: false,
      syncing: false,
      error: result.error,
      cacheState: result.cacheState,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({
      ...current,
      dataset: current.dataset?.lang === lang ? current.dataset : null,
      loading: true,
      syncing: false,
      error: null,
    }));

    loadTarkovData(lang)
      .then((result) => {
        if (cancelled) return;
        applyResult(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState((current) => ({
          ...current,
          loading: false,
          syncing: false,
          error: error instanceof Error ? error.message : 'Unexpected data error.',
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [lang, applyResult]);

  const sync = useCallback(async () => {
    const requestedLang = langRef.current;
    setState((current) => ({ ...current, syncing: true, error: null }));
    try {
      const result = await syncTarkovData(requestedLang);
      if (requestedLang !== langRef.current) return;
      applyResult(result);
    } catch (error) {
      if (requestedLang !== langRef.current) return;
      setState((current) => ({
        ...current,
        syncing: false,
        error: error instanceof Error ? error.message : 'Sync failed.',
      }));
    }
  }, [applyResult]);

  const dismissError = useCallback(() => {
    setState((current) => ({ ...current, error: null }));
  }, []);

  return { ...state, sync, dismissError };
}

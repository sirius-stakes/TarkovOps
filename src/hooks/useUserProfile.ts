import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Lang, ThemeMode } from '../types/tarkov';
import {
  PROFILE_STORAGE_KEY,
  buildProfileExport,
  createDefaultProfile,
  loadStoredProfile,
  parseUserProfile,
  type TraderLevel,
  type TraderLevels,
  type UserProfile,
} from '../types/userState';

export interface ImportResult {
  ok: boolean;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile>(() => loadStoredProfile());

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Storage may be full or blocked; the in-memory profile keeps working.
    }
  }, [profile]);

  const completedSet = useMemo(
    () => new Set(profile.completedTaskIds),
    [profile.completedTaskIds],
  );
  const favoriteTaskSet = useMemo(
    () => new Set(profile.favoriteTaskIds),
    [profile.favoriteTaskIds],
  );
  const favoriteItemSet = useMemo(
    () => new Set(profile.favoriteItemIds),
    [profile.favoriteItemIds],
  );

  const setLang = useCallback((lang: Lang) => {
    setProfile((current) => (current.lang === lang ? current : { ...current, lang }));
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setProfile((current) => (current.theme === theme ? current : { ...current, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setProfile((current) => ({
      ...current,
      theme: current.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const setTraderLevel = useCallback((trader: keyof TraderLevels, level: TraderLevel) => {
    setProfile((current) => ({
      ...current,
      traders: { ...current.traders, [trader]: level },
    }));
  }, []);

  const setFleaMarketUnlocked = useCallback((unlocked: boolean) => {
    setProfile((current) => ({ ...current, fleaMarketUnlocked: unlocked }));
  }, []);

  const toggleTask = useCallback((taskId: string) => {
    setProfile((current) => {
      const completed = current.completedTaskIds.includes(taskId);
      return {
        ...current,
        completedTaskIds: completed
          ? current.completedTaskIds.filter((id) => id !== taskId)
          : [...current.completedTaskIds, taskId],
      };
    });
  }, []);

  const setTaskCompleted = useCallback((taskId: string, completed: boolean) => {
    setProfile((current) => {
      const has = current.completedTaskIds.includes(taskId);
      if (has === completed) return current;
      return {
        ...current,
        completedTaskIds: completed
          ? [...current.completedTaskIds, taskId]
          : current.completedTaskIds.filter((id) => id !== taskId),
      };
    });
  }, []);

  const toggleFavoriteTask = useCallback((taskId: string) => {
    setProfile((current) => ({
      ...current,
      favoriteTaskIds: toggleId(current.favoriteTaskIds, taskId),
    }));
  }, []);

  const toggleFavoriteItem = useCallback((itemId: string) => {
    setProfile((current) => ({
      ...current,
      favoriteItemIds: toggleId(current.favoriteItemIds, itemId),
    }));
  }, []);

  const exportProfile = useCallback(() => {
    try {
      const content = buildProfileExport(profile);
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      anchor.href = url;
      anchor.download = `tarkovops-profile-${stamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return { ok: true as const };
    } catch (error) {
      return {
        ok: false as const,
        error: error instanceof Error ? error.message : 'Export failed.',
      };
    }
  }, [profile]);

  const importProfileFromFile = useCallback(async (file: File): Promise<ImportResult> => {
    try {
      const text = await file.text();
      const parsedJson: unknown = JSON.parse(text);
      const candidate =
        isRecord(parsedJson) && isRecord(parsedJson.profile) ? parsedJson.profile : parsedJson;
      const result = parseUserProfile(candidate);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      setProfile(result.profile);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof SyntaxError ? 'Invalid JSON file.' : 'Could not read the file.',
      };
    }
  }, []);

  const resetProfile = useCallback(() => {
    setProfile(createDefaultProfile());
  }, []);

  return {
    profile,
    completedSet,
    favoriteTaskSet,
    favoriteItemSet,
    setLang,
    setTheme,
    toggleTheme,
    setTraderLevel,
    setFleaMarketUnlocked,
    toggleTask,
    setTaskCompleted,
    toggleFavoriteTask,
    toggleFavoriteItem,
    exportProfile,
    importProfileFromFile,
    resetProfile,
  };
}

export type UserProfileController = ReturnType<typeof useUserProfile>;

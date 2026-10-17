import { useCallback, useEffect, useEffectEvent, useState } from 'react';

type Result<T> = { key: string | null; data?: T; error: boolean };

/**
 * Runs `load` whenever `key` changes (pass null to wait), and again on reload().
 * Results for an old key are dropped, so a slow response never overwrites a newer screen.
 */
export function useLoader<T>(key: string | null, load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T>>({ key: null, error: false });
  const [version, setVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const run = useEffectEvent(load);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (key === null) return;
    let active = true;
    run()
      .then(
        (data) => {
          if (active) setResult({ key, data, error: false });
        },
        () => {
          if (active)
            setResult((r) => ({ key, data: r.key === key ? r.data : undefined, error: true }));
        },
      )
      .finally(() => {
        if (active) setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [key, version]);

  const current = result.key === key;
  return {
    data: current ? result.data : undefined,
    error: current && result.error,
    loading: !current,
    refreshing,
    /** Reload quietly (e.g. after a realtime event). Stable across renders. */
    reload,
    /** Reload with the pull-to-refresh spinner. Stable across renders. */
    refresh,
  };
}

/** Unwraps a Supabase response, throwing its error so useLoader reports it. */
export function must<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

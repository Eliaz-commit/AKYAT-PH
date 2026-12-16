import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { confirm } from '@/lib/confirm';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type SavedTrails = {
  /** Ids of the trails the signed-in hiker saved. Empty when signed out. */
  ids: ReadonlySet<string>;
  /** Saves or unsaves a trail. Signed out, it says why and offers to sign in. */
  toggle: (trailId: string) => void;
  /** Bumps whenever the hiker saves or unsaves, so lists can refetch. */
  version: number;
  /** True once `ids` holds the signed-in hiker's saved trails. */
  ready: boolean;
};

const SavedTrailsContext = createContext<SavedTrails>({
  ids: new Set(),
  toggle: () => {},
  version: 0,
  ready: false,
});

/**
 * The hiker's saved trails, shared by every bookmark in the app. Bookmarks change at once and the
 * write follows; if it fails, the bookmark goes back and the hiker is told.
 */
export function SavedTrailsProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const [state, setState] = useState<{ user: string | null; ids: ReadonlySet<string> }>({
    user: null,
    ids: new Set(),
  });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    // RLS returns only this hiker's rows.
    void supabase
      .from('saved_trails')
      .select('trail_id')
      .then(({ data }) => {
        if (active && data) setState({ user: userId, ids: new Set(data.map((r) => r.trail_id)) });
      });
    return () => {
      active = false;
    };
  }, [userId]);

  // Another account's bookmarks never show, even for the moment before the new list loads.
  const ready = !!userId && state.user === userId;
  const ids = ready ? state.ids : EMPTY;

  const toggle = useCallback(
    (trailId: string) => {
      if (!userId) {
        void confirm(
          'Sign in to save trails',
          'Saved trails live in your account, so they follow you to every device.',
          'Sign in',
          { cancel: 'Not now', destructive: false },
        ).then((yes) => yes && router.navigate('/account'));
        return;
      }
      const saving = !ids.has(trailId);
      const flip = (save: boolean) =>
        setState((s) => {
          const next = new Set(s.user === userId ? s.ids : []);
          if (save) next.add(trailId);
          else next.delete(trailId);
          return { user: userId, ids: next };
        });
      flip(saving);
      const write = saving
        ? supabase.from('saved_trails').insert({ trail_id: trailId })
        : supabase.from('saved_trails').delete().eq('trail_id', trailId);
      void write.then(({ error }) => {
        // Saving one that's already saved (another device) is still saved.
        if (error && error.code !== '23505') {
          flip(!saving);
          Alert.alert(
            saving ? "Couldn't save the trail" : "Couldn't remove the trail",
            'Check your connection and try again.',
          );
          return;
        }
        setVersion((v) => v + 1);
      });
    },
    [ids, userId],
  );

  return (
    <SavedTrailsContext value={{ ids, toggle, version, ready }}>{children}</SavedTrailsContext>
  );
}

const EMPTY: ReadonlySet<string> = new Set();

export function useSavedTrails() {
  return useContext(SavedTrailsContext);
}

import { useCallback, useState } from 'react';

import { useLoader } from '@/hooks/use-loader';
import { fetchPosts, type FeedFilter } from '@/lib/community';

type Page = Awaited<ReturnType<typeof fetchPosts>>;

/**
 * A feed of posts, 20 at a time: the first page loads with the screen, more() adds the
 * next. Changing the filter or the hiker starts over.
 */
export function useFeed(filter: FeedFilter | null, userId: string | null) {
  const key = filter ? `${JSON.stringify(filter)}:${userId ?? ''}` : null;
  const first = useLoader(key, () => fetchPosts(filter!, userId));
  const [extra, setExtra] = useState<{ key: string | null; pages: Page[] }>({
    key: null,
    pages: [],
  });
  const [loadingMore, setLoadingMore] = useState(false);

  const pages = [...(first.data ? [first.data] : []), ...(extra.key === key ? extra.pages : [])];
  const posts = pages.flatMap((p) => p.posts);
  const liked = new Set(pages.flatMap((p) => [...p.liked]));
  const hasMore = pages.at(-1)?.more ?? false;

  const { refresh: refreshFirst, reload: reloadFirst } = first;
  const refresh = useCallback(() => {
    setExtra({ key: null, pages: [] });
    refreshFirst();
  }, [refreshFirst]);
  const reload = useCallback(() => {
    setExtra({ key: null, pages: [] });
    reloadFirst();
  }, [reloadFirst]);

  async function more() {
    const last = posts.at(-1);
    if (!filter || !last || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchPosts(filter, userId, last.created_at);
      setExtra((e) => ({ key, pages: [...(e.key === key ? e.pages : []), page] }));
    } finally {
      setLoadingMore(false);
    }
  }

  return {
    posts,
    liked,
    hasMore,
    more,
    loadingMore,
    loading: first.loading,
    error: first.error,
    refreshing: first.refreshing,
    refresh,
    reload,
  };
}

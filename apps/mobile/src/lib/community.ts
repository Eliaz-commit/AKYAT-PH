// The community: the trail feed, follows, blocks, and hiking groups. Posts are public;
// authors show as a first name and last initial. Photos go to the public post-photos
// bucket at <user_id>/<random>.jpg, shrunk and stripped of EXIF (GPS included) first.

import { POST_PHOTOS_MAX, type GroupJoinPolicy, type GroupRole } from '@akyatph/schemas';

import { must } from '@/hooks/use-loader';
import { UserFacingError } from './errors';
import { preparePhoto, randomName, readBytes } from './flora';
import { supabase } from './supabase';

const PHOTOS = 'post-photos';
const PAGE = 20;

const POST_COLUMNS =
  'id, author_id, author_name, trail_id, group_id, verified, body, photo_paths, summited_on, like_count, comment_count, hidden_at, created_at, trail:trails(slug, name, masl, photo_path), group:groups(id, name)';

export type Post = Awaited<ReturnType<typeof fetchPosts>>['posts'][number];

export type FeedFilter = {
  /** Only people the signed-in hiker follows. */
  following?: boolean;
  groupId?: string;
  authorId?: string;
  trailId?: string;
};

/** The public URL of a post photo. */
export function postPhotoUri(path: string) {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  return `${base}/storage/v1/object/public/${PHOTOS}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * A page of posts, newest first, before `before` (a created_at) when paging. Fills in which
 * ones the signed-in hiker liked, and leaves out hikers they blocked.
 */
export async function fetchPosts(filter: FeedFilter, userId: string | null, before?: string) {
  let followees: string[] | null = null;
  if (filter.following) {
    if (!userId) return { posts: [], liked: new Set<string>(), more: false };
    const rows = must(await supabase.from('follows').select('followee_id')) ?? [];
    followees = rows.map((r) => r.followee_id);
    if (!followees.length) return { posts: [], liked: new Set<string>(), more: false };
  }

  let query = supabase
    .from('posts')
    .select(POST_COLUMNS)
    .is('hidden_at', null)
    .order('created_at', { ascending: false })
    .limit(PAGE + 1);
  if (followees) query = query.in('author_id', followees);
  if (filter.groupId) query = query.eq('group_id', filter.groupId);
  else if (!filter.authorId) query = query.is('group_id', null);
  if (filter.authorId) query = query.eq('author_id', filter.authorId);
  if (filter.trailId) query = query.eq('trail_id', filter.trailId);
  if (before) query = query.lt('created_at', before);

  const [found, blockRows] = await Promise.all([
    query.then(must),
    userId ? supabase.from('blocks').select('blocked_id').then(must) : [],
  ]);
  const rows = found ?? [];
  const blocked = blockRows ?? [];
  const hidden = new Set(blocked.map((b) => b.blocked_id));
  const posts = rows.slice(0, PAGE).filter((p) => !hidden.has(p.author_id));
  const liked = await likedPosts(
    userId,
    posts.map((p) => p.id),
  );
  return { posts, liked, more: rows.length > PAGE };
}

async function likedPosts(userId: string | null, ids: string[]) {
  if (!userId || !ids.length) return new Set<string>();
  const rows = must(await supabase.from('post_likes').select('post_id').in('post_id', ids)) ?? [];
  return new Set(rows.map((r) => r.post_id));
}

/** One post with its comments, oldest first. Null when it's gone or hidden. */
export async function fetchPost(id: string, userId: string | null) {
  const [post, commentRows, blockRows] = await Promise.all([
    supabase.from('posts').select(POST_COLUMNS).eq('id', id).maybeSingle().then(must),
    supabase
      .from('post_comments')
      .select('id, author_id, author_name, body, created_at')
      .eq('post_id', id)
      .is('hidden_at', null)
      .order('created_at')
      .then(must),
    userId ? supabase.from('blocks').select('blocked_id').then(must) : [],
  ]);
  if (!post) return null;
  const comments = commentRows ?? [];
  const hidden = new Set((blockRows ?? []).map((b) => b.blocked_id));
  const liked = await likedPosts(userId, [post.id]);
  return {
    post,
    liked: liked.has(post.id),
    comments: comments.filter((c) => !hidden.has(c.author_id)),
  };
}

export async function setLiked(postId: string, like: boolean) {
  const { error } = like
    ? await supabase.from('post_likes').insert({ post_id: postId })
    : await supabase.from('post_likes').delete().eq('post_id', postId);
  // Liking one that's already liked (another device) is still liked.
  if (error && error.code !== '23505') throw error;
}

export async function addComment(postId: string, body: string) {
  const text = body.trim();
  if (!text) throw new UserFacingError('Write something first.');
  const { error } = await supabase
    .from('post_comments')
    .insert({ post_id: postId, body: text.slice(0, 500) });
  if (error) {
    throw new UserFacingError(
      error.code === '42501'
        ? "You can't comment on this post."
        : "Your comment didn't post. Try again.",
    );
  }
}

export async function deleteComment(id: string) {
  must(await supabase.from('post_comments').delete().eq('id', id));
}

/** A photo the hiker picked, before it's shrunk and uploaded. */
export type PickedPhoto = { uri: string; width: number; height: number };

export type NewPost = {
  body: string;
  photos: PickedPhoto[];
  trailId: string | null;
  /** A completed booking of theirs: the post becomes a verified summit. */
  bookingId: string | null;
  groupId: string | null;
  summitedOn: string | null;
};

/** Shrinks and uploads the photos, then posts. Returns the new post's id. */
export async function createPost(userId: string, post: NewPost): Promise<string> {
  const body = post.body.trim();
  if (!body) throw new UserFacingError('Write a few words about the climb.');
  const paths: string[] = [];
  try {
    for (const photo of post.photos.slice(0, POST_PHOTOS_MAX)) {
      const small = await preparePhoto(photo.uri, photo.width, photo.height);
      const path = `${userId}/${randomName()}.jpg`;
      const { error } = await supabase.storage
        .from(PHOTOS)
        .upload(path, await readBytes(small.uri), { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      paths.push(path);
    }
    const { data, error } = await supabase
      .from('posts')
      .insert({
        body: body.slice(0, 1000),
        photo_paths: paths,
        trail_id: post.trailId,
        booking_id: post.bookingId,
        group_id: post.groupId,
        summited_on: post.summitedOn,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  } catch (error) {
    // Don't leave photos behind for a post that didn't make it.
    if (paths.length) await supabase.storage.from(PHOTOS).remove(paths);
    if (error instanceof UserFacingError) throw error;
    throw new UserFacingError("Your post didn't go up. Check your connection and try again.");
  }
}

export async function deletePost(post: Pick<Post, 'id' | 'photo_paths'>) {
  must(await supabase.from('posts').delete().eq('id', post.id));
  if (post.photo_paths.length) await supabase.storage.from(PHOTOS).remove(post.photo_paths);
}

export async function reportPost(postId: string, reason: string) {
  const { error } = await supabase.rpc('report_post', { p_post: postId, p_reason: reason });
  if (error) throw new UserFacingError("The report didn't send. Try again.");
}

// ── People ──────────────────────────────────────────────────────────────────

export type Climb = {
  slug: string;
  name: string;
  mountain: string;
  region: string;
  masl: number;
  difficulty: number;
  photo_path: string | null;
  elevation_profile: unknown;
  start_date: string;
  end_date: string;
};

export type PublicProfile = {
  id: string;
  name: string;
  bio: string | null;
  since: string;
  show_climbs: boolean;
  is_me: boolean;
  followers: number;
  following: number;
  is_following: boolean;
  is_blocked: boolean;
  /** Null when the hiker keeps their climbs private. */
  climbs: Climb[] | null;
};

export async function fetchPublicProfile(id: string): Promise<PublicProfile | null> {
  const data = must(await supabase.rpc('public_profile', { p_user: id }));
  return (data as PublicProfile | null) ?? null;
}

export async function setFollowing(userId: string, follow: boolean) {
  const { error } = follow
    ? await supabase.from('follows').insert({ followee_id: userId })
    : await supabase.from('follows').delete().eq('followee_id', userId);
  if (error && error.code !== '23505') {
    throw new UserFacingError(
      error.code === '42501' ? "You can't follow this hiker." : "That didn't save. Try again.",
    );
  }
}

export async function setBlocked(userId: string, block: boolean) {
  const { error } = block
    ? await supabase.from('blocks').insert({ blocked_id: userId })
    : await supabase.from('blocks').delete().eq('blocked_id', userId);
  if (error && error.code !== '23505') throw new UserFacingError("That didn't save. Try again.");
}

// ── Groups ──────────────────────────────────────────────────────────────────

export type GroupSummary = {
  id: string;
  name: string;
  about: string | null;
  home_region: string | null;
  join_policy: GroupJoinPolicy;
  is_verified: boolean;
  member_count: number;
};

export type GroupTrip = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  price_php: number;
  seats_left: number;
  trail_slug: string;
  trail_name: string;
  photo_path: string | null;
  joiners: number;
};

export type GroupDetail = GroupSummary & {
  created_at: string;
  hidden: boolean;
  my_role: GroupRole | null;
  my_status: 'active' | 'pending' | null;
  members: { id: string; name: string; role: GroupRole }[];
  requests: { id: string; name: string; requested_at: string }[];
  trips: GroupTrip[];
};

/** Groups the hiker is in or asked to join, and the rest, biggest first. */
export async function fetchGroups(userId: string | null) {
  const [groups, mine] = await Promise.all([
    supabase
      .from('groups')
      .select('id, name, about, home_region, join_policy, is_verified, member_count')
      .is('hidden_at', null)
      .order('is_verified', { ascending: false })
      .order('member_count', { ascending: false })
      .limit(100)
      .then(must),
    userId
      ? supabase.from('group_members').select('group_id, status, role').then(must)
      : Promise.resolve([]),
  ]);
  const status = new Map((mine ?? []).map((m) => [m.group_id, m.status]));
  const all = (groups ?? []) as GroupSummary[];
  return {
    joined: all.filter((g) => status.get(g.id) === 'active'),
    pending: all.filter((g) => status.get(g.id) === 'pending'),
    others: all.filter((g) => !status.has(g.id)),
  };
}

export async function fetchGroup(id: string): Promise<GroupDetail | null> {
  const data = must(await supabase.rpc('group_detail', { p_group: id }));
  return (data as GroupDetail | null) ?? null;
}

/** Calls a group function, turning its errors into words for the hiker. */
async function groupCall<T>(run: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await run;
  if (error) throw new UserFacingError(error.message || "That didn't work. Try again.");
  return data;
}

export const groups = {
  create: (name: string, about: string, region: string, policy: GroupJoinPolicy) =>
    groupCall(
      supabase.rpc('create_group', {
        p_name: name,
        p_about: about,
        p_home_region: region,
        p_join_policy: policy,
      }),
    ),
  update: (id: string, name: string, about: string, region: string, policy: GroupJoinPolicy) =>
    groupCall(
      supabase.rpc('update_group', {
        p_group: id,
        p_name: name,
        p_about: about,
        p_home_region: region,
        p_join_policy: policy,
      }),
    ),
  join: (id: string) => groupCall(supabase.rpc('join_group', { p_group: id })),
  leave: (id: string) => groupCall(supabase.rpc('leave_group', { p_group: id })),
  remove: (id: string) => groupCall(supabase.rpc('delete_group', { p_group: id })),
  review: (id: string, user: string, approve: boolean) =>
    groupCall(
      supabase.rpc('review_group_request', { p_group: id, p_user: user, p_approve: approve }),
    ),
  pin: (id: string, expedition: string, pin: boolean) =>
    groupCall(
      supabase.rpc('pin_group_trip', { p_group: id, p_expedition: expedition, p_pin: pin }),
    ),
};

-- Community (design doc Phase 7): public profiles, follows, the trail feed, and hiking
-- groups. It all hangs off profiles and trails and leaves the booking core alone.
--
-- Privacy: other hikers see a first name and last initial (review_author_name), a short
-- bio, and follower counts. Summit history shows only when the hiker turns on
-- profiles.show_climbs. Phones, emails, birthdates, and bookings never show.
--
-- Social notifications (followers, comments, group requests) are in-app only: they skip
-- email, and their links point at app screens.

-- ── Public profiles ─────────────────────────────────────────────────────────

alter table public.profiles
  add column bio text check (char_length(bio) <= 160),
  add column show_climbs boolean not null default false;

grant update (bio, show_climbs) on public.profiles to authenticated;

-- ── Notification kinds ──────────────────────────────────────────────────────

-- Mirrored in packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
  'clearance_reviewed', 'trip_completed', 'review_replied',
  'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
  'member_joined', 'operator_verification', 'operator_registered',
  'payout_paid', 'guide_assigned',
  'new_follower', 'post_comment', 'group_request', 'group_approved', 'post_reported'
));

-- A notification that stays in the app: no email copy. Skips the person who caused it.
create function public.notify_in_app(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_user = (select auth.uid()) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link, email_status)
  values (p_user, p_kind, left(p_title, 160), left(p_body, 600), p_link, 'skipped');
end;
$$;

-- ── Blocks ──────────────────────────────────────────────────────────────────

-- A hiker can block another: the blocked hiker can't follow them or comment on their
-- posts, and the app hides the blocked hiker's posts and comments from the blocker.
create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocked_id) on public.blocks to authenticated;

create policy "Hikers see their blocks" on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "Hikers block others" on public.blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "Hikers unblock" on public.blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- Whether p_user has blocked the signed-in hiker. Blocks are private, so policies ask here.
create function public.is_blocked_by(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
     where b.blocker_id = p_user and b.blocked_id = (select auth.uid())
  );
$$;

-- ── Follows ─────────────────────────────────────────────────────────────────

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select, delete on public.follows to authenticated;
grant insert (followee_id) on public.follows to authenticated;

-- Hikers see whom they follow; follower counts come from public_profile().
create policy "Hikers see whom they follow" on public.follows
  for select to authenticated using (follower_id = (select auth.uid()));
create policy "Hikers follow others" on public.follows
  for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.is_blocked_by(followee_id));
create policy "Hikers unfollow" on public.follows
  for delete to authenticated using (follower_id = (select auth.uid()));

-- Blocking someone ends follows both ways.
create function public.end_follows_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and followee_id = new.blocked_id)
      or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return null;
end;
$$;

create trigger blocks_end_follows after insert on public.blocks
  for each row execute function public.end_follows_on_block();

create function public.notify_new_follower()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select public.review_author_name(p.full_name) into v_name
    from public.profiles p where p.id = new.follower_id;
  perform public.notify_in_app(new.followee_id, 'new_follower',
    coalesce(v_name, 'A hiker') || ' followed you', 'See their profile and summits.',
    '/hikers/' || new.follower_id);
  return null;
end;
$$;

create trigger follows_notify after insert on public.follows
  for each row execute function public.notify_new_follower();

-- ── Groups ──────────────────────────────────────────────────────────────────

-- Any hiker can start a hiking club. Open groups take anyone; approval groups take a
-- request that an owner or admin accepts. Admins can mark a club verified, and hide one.
-- Mirrored in packages/schemas/src/constants.ts (GROUP_JOIN_POLICIES, GROUP_ROLES).
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 3 and 60),
  about text check (char_length(about) <= 500),
  home_region text check (char_length(home_region) <= 60),
  join_policy text not null default 'open' check (join_policy in ('open', 'approval')),
  is_verified boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  member_count integer not null default 0 check (member_count >= 0),
  hidden_at timestamptz,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index groups_member_count_idx on public.groups (member_count desc) where hidden_at is null;

create trigger groups_updated_at before update on public.groups
  for each row execute function public.set_updated_at();

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'pending')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

-- Departures a group pins for its members to book together.
create table public.group_trips (
  group_id uuid not null references public.groups (id) on delete cascade,
  expedition_id uuid not null references public.expeditions (id) on delete cascade,
  pinned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, expedition_id)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_trips enable row level security;
revoke all on public.groups, public.group_members, public.group_trips from anon, authenticated;

-- Clubs are public. Every change goes through the functions below.
grant select on public.groups, public.group_trips to anon, authenticated;
grant select on public.group_members to authenticated;

create function public.is_group_member(p_group uuid, p_managers_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active'
       and (not p_managers_only or m.role in ('owner', 'admin'))
  );
$$;

create policy "Visible groups are public; members and admins see hidden ones" on public.groups
  for select to anon, authenticated
  using (hidden_at is null or public.is_group_member(id) or public.is_admin());
create policy "Pinned trips are public" on public.group_trips
  for select to anon, authenticated using (true);
-- Hikers see their own memberships; member lists come from group_detail().
create policy "Hikers see their memberships" on public.group_members
  for select to authenticated using (user_id = (select auth.uid()));

-- Keeps groups.member_count to the active members.
create function public.count_group_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid := coalesce(new.group_id, old.group_id);
begin
  update public.groups g
     set member_count = (select count(*) from public.group_members m
                          where m.group_id = v_group and m.status = 'active')
   where g.id = v_group;
  return null;
end;
$$;

create trigger group_members_count after insert or update or delete on public.group_members
  for each row execute function public.count_group_members();

-- A group never sits without an owner: when the last one goes (their account was
-- deleted), the longest-standing admin, else member, takes over. An empty group goes.
create function public.keep_group_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  if old.role <> 'owner' or old.status <> 'active'
     or not exists (select 1 from public.groups g where g.id = old.group_id)
     or exists (select 1 from public.group_members m
                 where m.group_id = old.group_id and m.role = 'owner' and m.status = 'active') then
    return null;
  end if;
  select m.user_id into v_next from public.group_members m
   where m.group_id = old.group_id and m.status = 'active'
   order by case m.role when 'admin' then 0 else 1 end, m.created_at
   limit 1;
  if v_next is null then
    delete from public.groups where id = old.group_id;
  else
    update public.group_members set role = 'owner' where group_id = old.group_id and user_id = v_next;
  end if;
  return null;
end;
$$;

create trigger group_members_keep_owner after delete on public.group_members
  for each row execute function public.keep_group_owner();

-- Starts a group with the signed-in hiker as its owner.
create function public.create_group(
  p_name text, p_about text default null, p_home_region text default null, p_join_policy text default 'open'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group uuid;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 3 and 60 then
    raise exception 'Give the group a name of 3 to 60 characters'
      using errcode = 'invalid_parameter_value', hint = 'invalid_name';
  end if;
  if coalesce(p_join_policy, 'open') not in ('open', 'approval') then
    raise exception 'Unknown join setting' using errcode = 'invalid_parameter_value', hint = 'invalid_policy';
  end if;
  insert into public.groups (name, about, home_region, join_policy, created_by)
  values (trim(p_name), nullif(left(trim(coalesce(p_about, '')), 500), ''),
          nullif(left(trim(coalesce(p_home_region, '')), 60), ''), coalesce(p_join_policy, 'open'), v_user)
  returning id into v_group;
  insert into public.group_members (group_id, user_id, role, status) values (v_group, v_user, 'owner', 'active');
  return v_group;
end;
$$;

-- Owners and admins edit the group's details.
create function public.update_group(
  p_group uuid, p_name text, p_about text, p_home_region text, p_join_policy text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_group_member(p_group, true) then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 3 and 60 then
    raise exception 'Give the group a name of 3 to 60 characters'
      using errcode = 'invalid_parameter_value', hint = 'invalid_name';
  end if;
  if p_join_policy not in ('open', 'approval') then
    raise exception 'Unknown join setting' using errcode = 'invalid_parameter_value', hint = 'invalid_policy';
  end if;
  update public.groups
     set name = trim(p_name),
         about = nullif(left(trim(coalesce(p_about, '')), 500), ''),
         home_region = nullif(left(trim(coalesce(p_home_region, '')), 60), ''),
         join_policy = p_join_policy
   where id = p_group;
end;
$$;

-- Joins a group: at once if it's open, as a request if it needs approval. Returns the
-- membership's status ('active' or 'pending').
create function public.join_group(p_group uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_g public.groups;
  v_status text;
  v_name text;
  v_manager uuid;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;
  select * into v_g from public.groups where id = p_group and hidden_at is null;
  if not found then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  select m.status into v_status from public.group_members m where m.group_id = p_group and m.user_id = v_user;
  if found then
    return v_status;
  end if;

  v_status := case v_g.join_policy when 'open' then 'active' else 'pending' end;
  insert into public.group_members (group_id, user_id, role, status) values (p_group, v_user, 'member', v_status);

  if v_status = 'pending' then
    select public.review_author_name(p.full_name) into v_name from public.profiles p where p.id = v_user;
    for v_manager in
      select m.user_id from public.group_members m
       where m.group_id = p_group and m.status = 'active' and m.role in ('owner', 'admin')
    loop
      perform public.notify_in_app(v_manager, 'group_request', coalesce(v_name, 'A hiker') || ' wants to join',
        v_g.name || ' has a new request to review.', '/groups/' || p_group);
    end loop;
  end if;
  return v_status;
end;
$$;

-- Leaves a group, or withdraws a request. The last owner can't leave a group that still
-- has members; they delete it instead.
create function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_m public.group_members;
begin
  select * into v_m from public.group_members where group_id = p_group and user_id = v_user for update;
  if not found then
    return;
  end if;
  if v_m.role = 'owner' and not exists (
    select 1 from public.group_members o
     where o.group_id = p_group and o.role = 'owner' and o.status = 'active' and o.user_id <> v_user
  ) then
    raise exception 'You''re the group''s only owner. Delete the group instead.'
      using errcode = 'invalid_parameter_value', hint = 'only_owner';
  end if;
  delete from public.group_members where group_id = p_group and user_id = v_user;
end;
$$;

-- An owner or admin accepts or turns down a request to join.
create function public.review_group_request(p_group uuid, p_user uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not public.is_group_member(p_group, true) then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  if p_approve then
    update public.group_members set status = 'active'
     where group_id = p_group and user_id = p_user and status = 'pending';
    if found then
      select g.name into v_name from public.groups g where g.id = p_group;
      perform public.notify_in_app(p_user, 'group_approved', 'You''re in ' || v_name,
        'Your request to join was accepted.', '/groups/' || p_group);
    end if;
  else
    delete from public.group_members where group_id = p_group and user_id = p_user and status = 'pending';
  end if;
end;
$$;

-- Only an owner deletes a group. Its posts go with it.
create function public.delete_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.role = 'owner' and m.status = 'active'
  ) then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  delete from public.groups where id = p_group;
end;
$$;

-- Owners and admins pin an upcoming, published departure, or unpin it.
create function public.pin_group_trip(p_group uuid, p_expedition uuid, p_pin boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_group_member(p_group, true) then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  if not p_pin then
    delete from public.group_trips where group_id = p_group and expedition_id = p_expedition;
    return;
  end if;
  if not exists (
    select 1 from public.expeditions e
     where e.id = p_expedition and e.status = 'published' and e.start_date > public.manila_today()
  ) then
    raise exception 'Only upcoming, published trips can be pinned'
      using errcode = 'invalid_parameter_value', hint = 'trip_not_open';
  end if;
  insert into public.group_trips (group_id, expedition_id, pinned_by)
  values (p_group, p_expedition, (select auth.uid()))
  on conflict do nothing;
end;
$$;

-- Admins mark a club verified or hide it (with a reason). Both go in the audit log.
create function public.moderate_group(p_group uuid, p_verified boolean, p_hide boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if p_hide and coalesce(trim(p_reason), '') = '' then
    raise exception 'Say why it''s hidden' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  update public.groups
     set is_verified = p_verified,
         hidden_at = case when p_hide then coalesce(hidden_at, now()) else null end,
         hidden_reason = case when p_hide then left(trim(p_reason), 500) else null end
   where id = p_group;
  if not found then
    raise exception 'Group not found' using errcode = 'no_data_found', hint = 'group_not_found';
  end if;
  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), 'group.moderated', 'groups', p_group,
          jsonb_build_object('verified', p_verified, 'hidden', p_hide, 'reason', left(trim(p_reason), 500)));
end;
$$;

-- ── Posts ───────────────────────────────────────────────────────────────────

-- A summit log: words, up to four photos, the trail, and the day. A post tied to the
-- author's own completed booking is a verified summit. A post can belong to a group.
-- Photos live in the public post-photos bucket at <user_id>/<file>.jpg.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Shown in place of the private profile: first name and last initial.
  author_name text not null default 'A hiker' check (char_length(author_name) between 1 and 60),
  trail_id uuid references public.trails (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  group_id uuid references public.groups (id) on delete cascade,
  verified boolean not null default false,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 4),
  summited_on date,
  like_count integer not null default 0 check (like_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  hidden_at timestamptz,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at timestamptz not null default now()
);
create index posts_feed_idx on public.posts (created_at desc) where hidden_at is null;
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_trail_idx on public.posts (trail_id, created_at desc);
create index posts_group_idx on public.posts (group_id, created_at desc);
create index posts_booking_idx on public.posts (booking_id);

alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
-- Every column but booking_id, which stays between the author and AkyatPH.
grant select (id, author_id, author_name, trail_id, group_id, verified, body, photo_paths, summited_on,
              like_count, comment_count, hidden_at, hidden_reason, created_at)
  on public.posts to anon, authenticated;
grant insert (trail_id, booking_id, group_id, body, photo_paths, summited_on) on public.posts to authenticated;
grant delete on public.posts to authenticated;

create policy "Visible posts are public; authors and admins see hidden ones" on public.posts
  for select to anon, authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or public.is_admin());

create policy "Hikers post their own summit logs" on public.posts
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (trail_id is null or exists (select 1 from public.trails t where t.id = trail_id and t.is_published))
    and (booking_id is null or exists (
      select 1 from public.bookings b join public.expeditions e on e.id = b.expedition_id
       where b.id = booking_id and b.booker_id = (select auth.uid()) and b.status = 'completed'
         and (trail_id is null or e.trail_id = trail_id)))
    and (group_id is null or public.is_group_member(group_id))
    and (summited_on is null or summited_on <= public.manila_today())
    and not exists (
      select 1 from unnest(photo_paths) as p(path)
       where p.path not like (select auth.uid())::text || '/%')
  );

create policy "Authors delete their posts" on public.posts
  for delete to authenticated using (author_id = (select auth.uid()));

-- Fills in what the author doesn't set: their public name, the verified flag, and the
-- trail of a verified trip.
create function public.prepare_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select public.review_author_name(p.full_name) into new.author_name
    from public.profiles p where p.id = new.author_id;
  new.author_name := coalesce(new.author_name, 'A hiker');
  new.verified := new.booking_id is not null;
  if new.booking_id is not null and new.trail_id is null then
    select e.trail_id into new.trail_id
      from public.bookings b join public.expeditions e on e.id = b.expedition_id
     where b.id = new.booking_id;
  end if;
  new.like_count := 0;
  new.comment_count := 0;
  return new;
end;
$$;

create trigger posts_prepare before insert on public.posts
  for each row execute function public.prepare_post();

-- Admins hide a post (with a reason) or show it again. Both go in the audit log.
create function public.moderate_post(p_post uuid, p_hide boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if p_hide and coalesce(trim(p_reason), '') = '' then
    raise exception 'Say why it''s hidden' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  update public.posts
     set hidden_at = case when p_hide then now() else null end,
         hidden_reason = case when p_hide then left(trim(p_reason), 500) else null end
   where id = p_post;
  if not found then
    raise exception 'Post not found' using errcode = 'no_data_found', hint = 'post_not_found';
  end if;
  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), case when p_hide then 'post.hidden' else 'post.shown' end, 'posts', p_post,
          jsonb_build_object('reason', left(trim(p_reason), 500)));
end;
$$;

-- ── Photos ──────────────────────────────────────────────────────────────────

-- Public, so the feed loads for anyone. The app shrinks photos and drops EXIF (GPS
-- included) before uploading, as it does for plant photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "Hikers upload their post photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Hikers delete their post photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Likes ───────────────────────────────────────────────────────────────────

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user_idx on public.post_likes (user_id);

alter table public.post_likes enable row level security;
revoke all on public.post_likes from anon, authenticated;
grant select, delete on public.post_likes to authenticated;
grant insert (post_id) on public.post_likes to authenticated;

-- Hikers see their own likes (to fill the heart); counts are on the post.
create policy "Hikers see their likes" on public.post_likes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Hikers like visible posts" on public.post_likes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.hidden_at is null)
  );
create policy "Hikers unlike" on public.post_likes
  for delete to authenticated using (user_id = (select auth.uid()));

create function public.count_post_likes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts p
     set like_count = (select count(*) from public.post_likes l where l.post_id = v_post)
   where p.id = v_post;
  return null;
end;
$$;

create trigger post_likes_count after insert or delete on public.post_likes
  for each row execute function public.count_post_likes();

-- ── Comments ────────────────────────────────────────────────────────────────

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  author_name text not null default 'A hiker' check (char_length(author_name) between 1 and 60),
  body text not null check (char_length(trim(body)) between 1 and 500),
  hidden_at timestamptz,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at timestamptz not null default now()
);
create index post_comments_post_idx on public.post_comments (post_id, created_at);

alter table public.post_comments enable row level security;
revoke all on public.post_comments from anon, authenticated;
grant select on public.post_comments to anon, authenticated;
grant insert (post_id, body) on public.post_comments to authenticated;
grant delete on public.post_comments to authenticated;

create policy "Visible comments on visible posts are public" on public.post_comments
  for select to anon, authenticated
  using (
    (hidden_at is null or author_id = (select auth.uid()) or public.is_admin())
    and exists (select 1 from public.posts p where p.id = post_id)
  );
create policy "Hikers comment on visible posts" on public.post_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.posts p
       where p.id = post_id and p.hidden_at is null and not public.is_blocked_by(p.author_id))
  );
-- Commenters remove their comments; authors remove any comment on their post.
create policy "Commenters and post authors delete comments" on public.post_comments
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

create function public.prepare_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select public.review_author_name(p.full_name) into new.author_name
    from public.profiles p where p.id = new.author_id;
  new.author_name := coalesce(new.author_name, 'A hiker');
  return new;
end;
$$;

create trigger post_comments_prepare before insert on public.post_comments
  for each row execute function public.prepare_comment();

-- Keeps posts.comment_count, and tells the post's author about a new comment.
create function public.after_comment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post uuid := coalesce(new.post_id, old.post_id);
  v_author uuid;
begin
  update public.posts p
     set comment_count = (select count(*) from public.post_comments c
                           where c.post_id = v_post and c.hidden_at is null)
   where p.id = v_post
  returning p.author_id into v_author;
  if tg_op = 'INSERT' then
    perform public.notify_in_app(v_author, 'post_comment', new.author_name || ' commented on your post',
      '“' || left(new.body, 140) || '”', '/community/posts/' || v_post);
  end if;
  return null;
end;
$$;

create trigger post_comments_after after insert or delete or update of hidden_at on public.post_comments
  for each row execute function public.after_comment_change();

-- Admins hide a comment (with a reason) or show it again.
create function public.moderate_comment(p_comment uuid, p_hide boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if p_hide and coalesce(trim(p_reason), '') = '' then
    raise exception 'Say why it''s hidden' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  update public.post_comments
     set hidden_at = case when p_hide then now() else null end,
         hidden_reason = case when p_hide then left(trim(p_reason), 500) else null end
   where id = p_comment;
  if not found then
    raise exception 'Comment not found' using errcode = 'no_data_found', hint = 'comment_not_found';
  end if;
  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), case when p_hide then 'comment.hidden' else 'comment.shown' end,
          'post_comments', p_comment, jsonb_build_object('reason', left(trim(p_reason), 500)));
end;
$$;

-- ── Reports ─────────────────────────────────────────────────────────────────

-- Any signed-in hiker can report a post. Admins hear about it, and a post three hikers
-- report is hidden until an admin looks at it.
create table public.post_reports (
  post_id uuid not null references public.posts (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (post_id, reporter_id)
);

alter table public.post_reports enable row level security;
revoke all on public.post_reports from anon, authenticated;
grant select on public.post_reports to authenticated;
create policy "Admins read reports" on public.post_reports
  for select to authenticated using (public.is_admin());

create function public.report_post(p_post uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_reports integer;
  v_admin uuid;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Say what''s wrong' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  if not exists (select 1 from public.posts p where p.id = p_post and p.hidden_at is null) then
    raise exception 'Post not found' using errcode = 'no_data_found', hint = 'post_not_found';
  end if;
  insert into public.post_reports (post_id, reporter_id, reason)
  values (p_post, v_user, left(trim(p_reason), 300))
  on conflict (post_id, reporter_id) do nothing;
  if not found then
    return;
  end if;

  select count(*) into v_reports from public.post_reports where post_id = p_post;
  if v_reports >= 3 then
    update public.posts
       set hidden_at = now(), hidden_reason = 'Hidden after reports from 3 hikers, until an admin reviews it'
     where id = p_post and hidden_at is null;
  end if;
  for v_admin in select p.id from public.profiles p where p.is_admin loop
    perform public.notify(v_admin, 'post_reported', 'A post was reported',
      left(trim(p_reason), 300), '/admin/posts');
  end loop;
end;
$$;

-- ── Reading ─────────────────────────────────────────────────────────────────

-- A hiker's public profile. Climbs show when they turned on show_climbs (or to themselves).
create function public.public_profile(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_p public.profiles;
  v_self boolean;
begin
  select * into v_p from public.profiles where id = p_user;
  if not found then
    return null;
  end if;
  v_self := coalesce(v_me = p_user, false);
  return jsonb_build_object(
    'id', v_p.id,
    'name', public.review_author_name(v_p.full_name),
    'bio', v_p.bio,
    'since', v_p.created_at,
    'show_climbs', v_p.show_climbs,
    'is_me', v_self,
    'followers', (select count(*) from public.follows f where f.followee_id = p_user),
    'following', (select count(*) from public.follows f where f.follower_id = p_user),
    'is_following', exists (select 1 from public.follows f where f.follower_id = v_me and f.followee_id = p_user),
    'is_blocked', exists (select 1 from public.blocks b where b.blocker_id = v_me and b.blocked_id = p_user),
    'climbs', case when v_p.show_climbs or v_self then coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', t.slug, 'name', t.name, 'mountain', t.mountain, 'region', t.region,
               'masl', t.masl, 'difficulty', t.difficulty, 'photo_path', t.photo_path,
               'elevation_profile', t.elevation_profile,
               'start_date', e.start_date, 'end_date', e.end_date)
             order by e.start_date desc)
        from public.bookings b
        join public.expeditions e on e.id = b.expedition_id
        join public.trails t on t.id = e.trail_id
       where b.booker_id = p_user and b.status = 'completed'), '[]'::jsonb) end
  );
end;
$$;

-- A group with what its page needs: members by public name, the signed-in hiker's
-- membership, requests waiting (for owners and admins), and pinned departures with how
-- many members booked each (a count, never who).
create function public.group_detail(p_group uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_g public.groups;
  v_mine public.group_members;
  v_manager boolean;
begin
  select * into v_g from public.groups where id = p_group;
  if not found or (v_g.hidden_at is not null and not public.is_group_member(p_group) and not public.is_admin()) then
    return null;
  end if;
  select * into v_mine from public.group_members where group_id = p_group and user_id = v_me;
  v_manager := v_mine.status = 'active' and v_mine.role in ('owner', 'admin');
  return jsonb_build_object(
    'id', v_g.id,
    'name', v_g.name,
    'about', v_g.about,
    'home_region', v_g.home_region,
    'join_policy', v_g.join_policy,
    'is_verified', v_g.is_verified,
    'member_count', v_g.member_count,
    'created_at', v_g.created_at,
    'hidden', v_g.hidden_at is not null,
    'my_role', v_mine.role,
    'my_status', v_mine.status,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', public.review_author_name(p.full_name), 'role', m.role)
             order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at)
        from public.group_members m join public.profiles p on p.id = m.user_id
       where m.group_id = p_group and m.status = 'active'), '[]'::jsonb),
    'requests', case when coalesce(v_manager, false) then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', public.review_author_name(p.full_name),
                                          'requested_at', m.created_at) order by m.created_at)
        from public.group_members m join public.profiles p on p.id = m.user_id
       where m.group_id = p_group and m.status = 'pending'), '[]'::jsonb) else '[]'::jsonb end,
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'title', e.title, 'start_date', e.start_date, 'end_date', e.end_date,
               'price_php', e.price_php, 'seats_left', e.capacity - e.seats_taken,
               'trail_slug', t.slug, 'trail_name', t.name, 'photo_path', t.photo_path,
               'joiners', (select count(distinct b.booker_id) from public.bookings b
                            join public.group_members gm on gm.user_id = b.booker_id
                                 and gm.group_id = p_group and gm.status = 'active'
                           where b.expedition_id = e.id and b.status in ('confirmed', 'checked_in')))
             order by e.start_date)
        from public.group_trips gt
        join public.expeditions e on e.id = gt.expedition_id
        join public.trails t on t.id = e.trail_id
       where gt.group_id = p_group and e.status = 'published' and e.start_date > public.manila_today()), '[]'::jsonb)
  );
end;
$$;

-- ── Function privileges ─────────────────────────────────────────────────────

revoke execute on function
  public.notify_in_app(uuid, text, text, text, text),
  public.is_blocked_by(uuid),
  public.end_follows_on_block(),
  public.notify_new_follower(),
  public.is_group_member(uuid, boolean),
  public.count_group_members(),
  public.keep_group_owner(),
  public.create_group(text, text, text, text),
  public.update_group(uuid, text, text, text, text),
  public.join_group(uuid),
  public.leave_group(uuid),
  public.review_group_request(uuid, uuid, boolean),
  public.delete_group(uuid),
  public.pin_group_trip(uuid, uuid, boolean),
  public.moderate_group(uuid, boolean, boolean, text),
  public.prepare_post(),
  public.moderate_post(uuid, boolean, text),
  public.count_post_likes(),
  public.prepare_comment(),
  public.after_comment_change(),
  public.moderate_comment(uuid, boolean, text),
  public.report_post(uuid, text),
  public.public_profile(uuid),
  public.group_detail(uuid)
from public, anon, authenticated;

-- Policies call these for anyone reading.
grant execute on function public.is_blocked_by(uuid), public.is_group_member(uuid, boolean)
  to anon, authenticated;

grant execute on function
  public.create_group(text, text, text, text),
  public.update_group(uuid, text, text, text, text),
  public.join_group(uuid),
  public.leave_group(uuid),
  public.review_group_request(uuid, uuid, boolean),
  public.delete_group(uuid),
  public.pin_group_trip(uuid, uuid, boolean),
  public.moderate_group(uuid, boolean, boolean, text),
  public.moderate_post(uuid, boolean, text),
  public.moderate_comment(uuid, boolean, text),
  public.report_post(uuid, text)
to authenticated;

grant execute on function public.public_profile(uuid), public.group_detail(uuid) to anon, authenticated;

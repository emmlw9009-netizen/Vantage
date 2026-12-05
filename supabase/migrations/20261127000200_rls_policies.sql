-- Row level security for every table in public, with explicit policies, plus least-privilege grants.
-- Two walls: GRANTs decide which columns and verbs a browser role may use at all; POLICIES decide which rows.
-- The tests in supabase/tests/rls.test.sql check both, from two different signed-in users and from signed out.
--
-- Pattern: `(select auth.uid())` instead of `auth.uid()` so Postgres evaluates it once per query, not once per row.

-- ---------------------------------------------------------------------------------------------------------------
-- Start from nothing: the browser roles lose every privilege on every table, then get back only what is listed.
-- ---------------------------------------------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'consents', 'portfolios', 'positions', 'orders', 'trades', 'lessons_progress', 'missions', 'posts',
    'comments', 'likes', 'reports', 'blocks', 'challenges', 'chat_messages', 'ai_usage', 'ai_usage_global',
    'audit_log', 'subscriptions', 'stripe_events', 'email_preferences', 'email_log', 'deletion_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- profiles: public columns readable by any signed-in user; a user edits only their own name and avatar.
-- Private columns (is_banned, onboarded_at, migrated_at) are not granted to the browser at all.
-- ---------------------------------------------------------------------------------------------------------------
grant select (user_id, display_name, avatar_url, role, created_at) on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
create policy "profiles: signed-in users read public profile columns" on public.profiles
  for select to authenticated using (true);
create policy "profiles: users update their own row" on public.profiles
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- consents: append-only. Insert and read your own; no update, no delete (no policy and no grant for either).
-- ---------------------------------------------------------------------------------------------------------------
grant select, insert on public.consents to authenticated;
create policy "consents: users read their own" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "consents: users record their own" on public.consents
  for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- Simulated trading: read your own rows. Writes come only from the server (service role / import function), so a
-- user cannot edit a score, a fill or a balance through the public API.
-- ---------------------------------------------------------------------------------------------------------------
grant select on public.portfolios, public.positions, public.orders, public.trades to authenticated;
create policy "portfolios: users read their own" on public.portfolios
  for select to authenticated using (user_id = (select auth.uid()));
create policy "positions: users read their own" on public.positions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "orders: users read their own" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));
create policy "trades: users read their own" on public.trades
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- Learning progress: read, insert and update your own.
-- ---------------------------------------------------------------------------------------------------------------
grant select, insert, update on public.lessons_progress, public.missions to authenticated;
create policy "lessons_progress: users read their own" on public.lessons_progress
  for select to authenticated using (user_id = (select auth.uid()));
create policy "lessons_progress: users insert their own" on public.lessons_progress
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "lessons_progress: users update their own" on public.lessons_progress
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "missions: users read their own" on public.missions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "missions: users insert their own" on public.missions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "missions: users update their own" on public.missions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- Community: readable by all signed-in users, writable only by the author. Status (moderation) is server-only.
-- ---------------------------------------------------------------------------------------------------------------
grant select, delete on public.posts to authenticated;
grant insert (kind, body, symbol, user_id) on public.posts to authenticated;
grant update (body) on public.posts to authenticated;
create policy "posts: members read visible posts, authors their own" on public.posts
  for select to authenticated using (status = 'visible' or user_id = (select auth.uid()));
create policy "posts: authors create their own" on public.posts
  for insert to authenticated with check (user_id = (select auth.uid()) and not public.is_banned((select auth.uid())));
create policy "posts: authors edit their own" on public.posts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "posts: authors delete their own" on public.posts
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.comments to authenticated;
grant insert (post_id, body, user_id) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
create policy "comments: members read visible ones, authors their own" on public.comments
  for select to authenticated using (
    user_id = (select auth.uid())
    or (status = 'visible' and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible'))
  );
create policy "comments: authors create their own on visible posts" on public.comments
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and not public.is_banned((select auth.uid()))
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
  );
create policy "comments: authors edit their own" on public.comments
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "comments: authors delete their own" on public.comments
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.likes to authenticated;
grant insert (post_id, user_id) on public.likes to authenticated;
create policy "likes: signed-in users read likes on posts they can see" on public.likes
  for select to authenticated using (exists (select 1 from public.posts p where p.id = post_id));
create policy "likes: users like as themselves" on public.likes
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
  );
create policy "likes: users remove their own" on public.likes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Reports: any signed-in user files one as themselves; only the service role can read or resolve them.
grant insert (reporter_id, target_type, target_id, reason) on public.reports to authenticated;
create policy "reports: signed-in users file reports as themselves" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "reports: nobody but the service role reads them" on public.reports
  as restrictive for select to anon, authenticated using (false);

grant select, delete on public.blocks to authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;
create policy "blocks: users read their own" on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "blocks: users block as themselves" on public.blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "blocks: users remove their own" on public.blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

grant select on public.challenges to authenticated;
create policy "challenges: signed-in users read them" on public.challenges
  for select to authenticated using (true);

-- ---------------------------------------------------------------------------------------------------------------
-- Private, per-user rows the browser may read (and in two cases change).
-- ---------------------------------------------------------------------------------------------------------------
grant select, delete on public.chat_messages to authenticated;
create policy "chat_messages: users read their own" on public.chat_messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "chat_messages: users delete their own" on public.chat_messages
  for delete to authenticated using (user_id = (select auth.uid()));

grant select on public.subscriptions to authenticated;
create policy "subscriptions: users read their own plan" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

grant select (user_id, product_updates, unsubscribed_at, created_at, updated_at) on public.email_preferences to authenticated;
grant update (product_updates) on public.email_preferences to authenticated;
create policy "email_preferences: users read their own" on public.email_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "email_preferences: users change their own" on public.email_preferences
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- Server-only tables: an explicit "no client access" policy (and no grants). The service role bypasses RLS.
-- ---------------------------------------------------------------------------------------------------------------
create policy "ai_usage: server only" on public.ai_usage
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy "ai_usage_global: server only" on public.ai_usage_global
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy "audit_log: server only" on public.audit_log
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy "stripe_events: server only" on public.stripe_events
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy "email_log: server only" on public.email_log
  as restrictive for all to anon, authenticated using (false) with check (false);
create policy "deletion_log: server only" on public.deletion_log
  as restrictive for all to anon, authenticated using (false) with check (false);

-- The service role (server code only) keeps full access to everything above.
grant all on all tables in schema public to service_role;
grant usage on schema public to service_role;

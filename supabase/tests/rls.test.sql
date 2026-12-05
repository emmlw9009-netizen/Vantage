-- Row level security tests for Vantage. Run with the Supabase CLI:  supabase db reset && supabase test db
-- (or, without the CLI, on any local Postgres 15+: supabase/tests/local/run.sh — see docs/setup/supabase.md).
--
-- Two members, A and B, plus a signed-out visitor. B owns one row in every table. A must not be able to read,
-- change or delete any of B's private rows, must not be able to write as B, and must not be able to write the
-- server-only data (trades, plan, counters, logs) even for A. Signed-out visitors get nothing. Everything runs in
-- one transaction that is rolled back at the end, so the database is left exactly as it was.
begin;
create extension if not exists pgtap with schema extensions;
select plan(86);

-- ------------------------------------------------------------------------------------------------------------
-- Structure: RLS is on for every table, every table has a policy, and the signed-out role holds no privileges.
-- ------------------------------------------------------------------------------------------------------------
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint, 'every table in public has row level security enabled');
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)),
  0::bigint, 'every table in public has at least one explicit policy');
select is(
  (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'),
  0::bigint, 'the signed-out role (anon) has no privilege on any table or view');
select is(
  (select count(*) from information_schema.role_routine_grants
    where routine_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
      and routine_name in ('import_local_state', 'ai_consume', 'claim_stripe_event', 'apply_subscription', 'handle_new_user')),
  0::bigint, 'only the service role may run the import, rate-limit, Stripe and new-user functions');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0::bigint, 'every SECURITY DEFINER function pins its search_path');

-- ------------------------------------------------------------------------------------------------------------
-- Fixtures, written as the database owner (the way our server writes with the service role).
-- ------------------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'member-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'member-b@example.test');

select is((select count(*) from public.profiles where user_id in ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b')),
  2::bigint, 'a new auth user gets a profile automatically');
select is((select plan from public.subscriptions where user_id = '00000000-0000-4000-8000-00000000000b'),
  'free'::text, 'a new auth user starts on Free');

update public.profiles set display_name = 'Bee' where user_id = '00000000-0000-4000-8000-00000000000b';
insert into public.portfolios (id, user_id, cash_balance) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 1000),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 2000);
insert into public.positions (portfolio_id, user_id, symbol, quantity, avg_cost)
  values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'NVDA', 3, 100);
insert into public.orders (id, portfolio_id, user_id, client_id, symbol, side, type, quantity, status, placed_at)
  values ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'ord-b', 'NVDA', 'buy', 'market', 3, 'filled', now());
insert into public.trades (portfolio_id, user_id, client_id, symbol, side, quantity, price, executed_at, score)
  values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'trade-b', 'NVDA', 'buy', 3, 100, now(), 80);
insert into public.lessons_progress (user_id, lesson_id, quiz_score) values ('00000000-0000-4000-8000-00000000000b', 'position-sizing', 100);
insert into public.missions (user_id, mission_id, progress) values ('00000000-0000-4000-8000-00000000000b', 'first-trade', 1);
insert into public.posts (id, user_id, body, status) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000b', 'visible post by B', 'visible'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-00000000000b', 'hidden post by B', 'hidden'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-00000000000b', 'private import by B', 'private');
insert into public.comments (post_id, user_id, body) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000b', 'comment by B');
insert into public.likes (post_id, user_id) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000b');
insert into public.reports (reporter_id, target_type, target_id, reason) values ('00000000-0000-4000-8000-00000000000b', 'post', 'x', 'report by B');
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000a');
insert into public.challenges (week_start, title, rules, ends_at) values (current_date, 'Weekly challenge', 'Use a stop on every trade', now() + interval '7 days');
insert into public.chat_messages (user_id, role, content) values ('00000000-0000-4000-8000-00000000000b', 'user', 'chat by B');
insert into public.consents (user_id, kind, terms_version, privacy_version, age_confirmed_18) values ('00000000-0000-4000-8000-00000000000b', 'terms', 'v1', 'v1', true);
insert into public.ai_usage (subject, user_id, day, kind, request_count) values ('u:b', '00000000-0000-4000-8000-00000000000b', current_date, 'chat', 3);
insert into public.audit_log (actor_id, action) values ('00000000-0000-4000-8000-00000000000b', 'test');
insert into public.stripe_events (id, type) values ('evt_test_b', 'customer.subscription.updated');
insert into public.email_log (user_id, kind, ref) values ('00000000-0000-4000-8000-00000000000b', 'receipt', 'in_test_b');
insert into public.deletion_log (subject_hash) values (repeat('a', 64));
update public.subscriptions set plan = 'premium', status = 'active' where user_id = '00000000-0000-4000-8000-00000000000b';

-- ------------------------------------------------------------------------------------------------------------
-- Signed in as A.
-- ------------------------------------------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';

-- A cannot read any of B's private rows
select is((select count(*) from public.portfolios where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s portfolio');
select is((select count(*) from public.positions where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s positions');
select is((select count(*) from public.orders where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s orders');
select is((select count(*) from public.trades where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s trades');
select is((select count(*) from public.lessons_progress where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s lesson progress');
select is((select count(*) from public.missions where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s missions');
select is((select count(*) from public.chat_messages where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s coach chat');
select is((select count(*) from public.consents where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s consent records');
select is((select count(*) from public.subscriptions where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s plan');
select is((select count(*) from public.email_preferences where user_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot read B''s email preferences');
select is((select count(*) from public.blocks where blocker_id = '00000000-0000-4000-8000-00000000000b'), 0::bigint, 'A cannot see whom B blocked');
select is((select count(*) from public.subscriptions where user_id = '00000000-0000-4000-8000-00000000000a'), 1::bigint, 'A can read A''s own plan');

-- Community rows are readable by every signed-in user, except what moderation hid or what is private
select is((select count(*) from public.posts where id = '00000000-0000-4000-8000-0000000000c1'), 1::bigint, 'A reads B''s visible post');
select is((select count(*) from public.posts where id in ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c3')), 0::bigint, 'A cannot read B''s hidden or private (imported) posts');
select is((select count(*) from public.comments where user_id = '00000000-0000-4000-8000-00000000000b'), 1::bigint, 'A reads comments on visible posts');
select is((select count(*) from public.likes where user_id = '00000000-0000-4000-8000-00000000000b'), 1::bigint, 'A reads likes on visible posts');
select is((select display_name from public.profiles where user_id = '00000000-0000-4000-8000-00000000000b'), 'Bee'::text, 'A reads B''s public display name');
select is((select count(*) from public.challenges), 1::bigint, 'A reads the challenges');
select lives_ok($$select * from public.leaderboard$$, 'A can read the leaderboard');
select throws_ok($$select is_banned from public.profiles where user_id = '00000000-0000-4000-8000-00000000000b'$$, '42501', null, 'A cannot read B''s private profile columns (ban flag)');
select throws_ok($$select migrated_at from public.profiles where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'private profile columns are not readable even on A''s own row');
select throws_ok($$select unsubscribe_token from public.email_preferences$$, '42501', null, 'A cannot read unsubscribe tokens, even A''s own');

-- A cannot change or delete B's rows (the statements run but touch nothing)
with u as (update public.profiles set display_name = 'hacked' where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot rename B') from u;
with u as (update public.posts set body = 'hacked' where id = '00000000-0000-4000-8000-0000000000c1' returning 1) select is(count(*), 0::bigint, 'A cannot edit B''s post') from u;
with d as (delete from public.posts where id = '00000000-0000-4000-8000-0000000000c1' returning 1) select is(count(*), 0::bigint, 'A cannot delete B''s post') from d;
with u as (update public.comments set body = 'hacked' where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot edit B''s comment') from u;
with d as (delete from public.comments where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot delete B''s comment') from d;
with d as (delete from public.likes where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot remove B''s like') from d;
with u as (update public.lessons_progress set quiz_score = 0 where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot change B''s lesson progress') from u;
with u as (update public.missions set progress = 0 where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot change B''s missions') from u;
with d as (delete from public.chat_messages where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot delete B''s chat') from d;
with d as (delete from public.blocks where blocker_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot remove B''s blocks') from d;
with u as (update public.email_preferences set product_updates = true where user_id = '00000000-0000-4000-8000-00000000000b' returning 1) select is(count(*), 0::bigint, 'A cannot change B''s email preferences') from u;

-- A cannot write as B
select throws_ok($$insert into public.posts (user_id, body) values ('00000000-0000-4000-8000-00000000000b', 'as B')$$, '42501', null, 'A cannot post as B');
select throws_ok($$insert into public.comments (post_id, user_id, body) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000b', 'as B')$$, '42501', null, 'A cannot comment as B');
select throws_ok($$insert into public.likes (post_id, user_id) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000b')$$, '42501', null, 'A cannot like as B');
select throws_ok($$insert into public.consents (user_id, kind, terms_version, privacy_version, age_confirmed_18) values ('00000000-0000-4000-8000-00000000000b', 'terms', 'v1', 'v1', true)$$, '42501', null, 'A cannot record consent for B');
select throws_ok($$insert into public.lessons_progress (user_id, lesson_id) values ('00000000-0000-4000-8000-00000000000b', 'diversification')$$, '42501', null, 'A cannot write B''s lesson progress');
select throws_ok($$insert into public.missions (user_id, mission_id) values ('00000000-0000-4000-8000-00000000000b', 'use-stop')$$, '42501', null, 'A cannot write B''s missions');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values ('00000000-0000-4000-8000-00000000000b', 'post', 'x', 'as B')$$, '42501', null, 'A cannot file a report as B');
select throws_ok($$insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000a')$$, '42501', null, 'A cannot block as B');
select throws_ok($$insert into public.comments (post_id, user_id, body) values ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-00000000000a', 'on hidden')$$, '42501', null, 'A cannot comment on a hidden post');

-- A can do the things a member should
select lives_ok($$insert into public.posts (user_id, body) values ('00000000-0000-4000-8000-00000000000a', 'hello from A')$$, 'A posts as A');
select lives_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values ('00000000-0000-4000-8000-00000000000a', 'post', '00000000-0000-4000-8000-0000000000c1', 'spam')$$, 'A files a report as A');
select lives_ok($$insert into public.consents (user_id, kind, terms_version, privacy_version, age_confirmed_18) values ('00000000-0000-4000-8000-00000000000a', 'terms', 'v1', 'v1', true)$$, 'A records A''s own consent');
with u as (update public.profiles set display_name = 'Ay' where user_id = '00000000-0000-4000-8000-00000000000a' returning 1) select is(count(*), 1::bigint, 'A renames A') from u;
with u as (update public.email_preferences set product_updates = true where user_id = '00000000-0000-4000-8000-00000000000a' returning 1) select is(count(*), 1::bigint, 'A changes A''s own email preference') from u;

-- Reports are write-only for members; nobody but the service role reads them
select throws_ok($$select * from public.reports$$, '42501', null, 'A cannot read any report, not even A''s own');

-- Server-only data is not writable from the browser, even for A's own rows
select throws_ok($$insert into public.trades (portfolio_id, user_id, client_id, symbol, side, quantity, price, executed_at, score) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 't', 'SPY', 'buy', 1, 1, now(), 100)$$, '42501', null, 'A cannot write a trade (scores are server-only)');
select throws_ok($$update public.portfolios set cash_balance = 999999999 where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'A cannot change A''s cash balance');
select throws_ok($$update public.subscriptions set plan = 'elite' where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'A cannot give A a paid plan');
select throws_ok($$update public.profiles set role = 'admin' where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'A cannot make A an admin');
select throws_ok($$update public.profiles set is_banned = false where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'A cannot lift a ban');
select throws_ok($$update public.posts set status = 'visible' where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'A cannot change moderation status');
select throws_ok($$update public.consents set accepted_at = now() - interval '1 year' where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'consent records cannot be edited');
select throws_ok($$delete from public.consents where user_id = '00000000-0000-4000-8000-00000000000a'$$, '42501', null, 'consent records cannot be deleted');
select throws_ok($$select * from public.ai_usage$$, '42501', null, 'A cannot read the rate-limit counters');
select throws_ok($$select * from public.stripe_events$$, '42501', null, 'A cannot read Stripe events');
select throws_ok($$select * from public.email_log$$, '42501', null, 'A cannot read the email log');
select throws_ok($$select * from public.audit_log$$, '42501', null, 'A cannot read the audit log');
select throws_ok($$select * from public.deletion_log$$, '42501', null, 'A cannot read the deletion log');
select throws_ok($$select public.import_local_state('00000000-0000-4000-8000-00000000000a', '{}'::jsonb)$$, '42501', null, 'A cannot call the import function directly');
select throws_ok($$select public.ai_consume('u:a', '00000000-0000-4000-8000-00000000000a', 'chat', 1000, 1000)$$, '42501', null, 'A cannot call the rate limiter directly');
select throws_ok($$select public.apply_subscription('00000000-0000-4000-8000-00000000000a', null, null, null, 'elite', 'active', false, null, now())$$, '42501', null, 'A cannot call the plan writer directly');

-- ------------------------------------------------------------------------------------------------------------
-- Signed out.
-- ------------------------------------------------------------------------------------------------------------
reset role;
set local "request.jwt.claims" to '';
set local role anon;
select throws_ok($$select * from public.posts$$, '42501', null, 'signed-out visitors cannot read posts');
select throws_ok($$select * from public.profiles$$, '42501', null, 'signed-out visitors cannot read profiles');
select throws_ok($$select * from public.leaderboard$$, '42501', null, 'signed-out visitors cannot read the leaderboard');
select throws_ok($$insert into public.reports (reporter_id, target_type, target_id, reason) values (null, 'post', 'x', 'anon')$$, '42501', null, 'signed-out visitors cannot file reports');

-- ------------------------------------------------------------------------------------------------------------
-- The server-side functions, as the server would call them.
-- ------------------------------------------------------------------------------------------------------------
reset role;
select is(
  (select public.import_local_state('00000000-0000-4000-8000-00000000000a',
    '{"displayName":"Ay","portfolio":{"cash":99000,"startingBalance":100000},"positions":[{"symbol":"SPY","qty":2,"avgCost":500,"openedAt":"2026-11-20T10:00:00Z"}],"orders":[{"clientId":"o1","symbol":"SPY","side":"buy","type":"market","role":"entry","qty":2,"status":"filled","fillPrice":500,"placedAt":"2026-11-20T10:00:00Z","filledAt":"2026-11-20T10:00:00Z"}],"trades":[{"clientId":"t1","orderClientId":"o1","symbol":"SPY","side":"buy","role":"entry","qty":2,"price":500,"at":"2026-11-20T10:00:00Z","score":90,"flags":[]}]}'::jsonb) ->> 'status'),
  'imported'::text, 'the first import writes the browser''s progress');
select is(
  (select public.import_local_state('00000000-0000-4000-8000-00000000000a',
    '{"trades":[{"clientId":"t1","symbol":"SPY","side":"buy","role":"entry","qty":2,"price":500,"at":"2026-11-20T10:00:00Z","score":90,"flags":[]},{"clientId":"t2","symbol":"SPY","side":"buy","role":"entry","qty":1,"price":500,"at":"2026-11-20T11:00:00Z","score":90,"flags":[]}]}'::jsonb) ->> 'status'),
  'already_imported'::text, 'a second import (retry, second tab or device) is refused');
select is((select count(*) from public.trades where user_id = '00000000-0000-4000-8000-00000000000a'), 1::bigint, 'the second import added no trades: no duplicates');
select is((select ranked from public.trades where user_id = '00000000-0000-4000-8000-00000000000a'), false, 'imported trades are never ranked');

select is((select (public.ai_consume('u:test', null, 'chat', 2, 10) ->> 'allowed')::boolean), true, 'rate limiter: request 1 of 2 is allowed');
select is((select (public.ai_consume('u:test', null, 'chat', 2, 10) ->> 'allowed')::boolean), true, 'rate limiter: request 2 of 2 is allowed');
select is((select public.ai_consume('u:test', null, 'chat', 2, 10) ->> 'reason'), 'day'::text, 'rate limiter: request 3 of 2 is refused for the day');

select is((select public.claim_stripe_event('evt_test_new', 'invoice.paid')), 'new'::text, 'a new Stripe event is claimed once');
update public.stripe_events set status = 'processed' where id = 'evt_test_new';
select is((select public.claim_stripe_event('evt_test_new', 'invoice.paid')), 'duplicate'::text, 'a replayed Stripe event is recognised and ignored');

select is((select public.apply_subscription('00000000-0000-4000-8000-00000000000a', 'cus_A', 'sub_A', 'price_p', 'premium', 'active', false, now() + interval '30 days', now())), true, 'the webhook writes a plan');
select is((select public.apply_subscription('00000000-0000-4000-8000-00000000000a', 'cus_A', 'sub_A', 'price_p', 'free', 'canceled', false, null, now() - interval '1 hour')), false, 'an older Stripe read never overwrites a newer one');

select * from finish();
rollback;

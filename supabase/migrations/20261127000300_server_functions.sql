-- Server-side functions. Each is SECURITY DEFINER with an empty search_path, and only the roles named in its GRANT
-- may run it. Functions that write money-like data, plans or counters are for the service role only (our server).

-- ---------------------------------------------------------------------------------------------------------------
-- First-sign-in import of the browser's local progress (docs/backend/research-report.md section 8.4).
-- The payload was validated, capped and recomputed by our server (src/lib/account-import.ts) before it gets here.
-- Idempotent twice over: the profile row is locked and migrated_at is checked first, so a second call (a retry, a
-- double click, a second tab or device) writes nothing; and every row carries the browser's own id under a unique
-- (user_id, client_id) key with ON CONFLICT DO NOTHING, so a trade can never be inserted twice. One call is one
-- transaction: if any row is rejected, nothing is written and migrated_at stays empty, so it can be tried again.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.import_local_state(p_user_id uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_migrated timestamptz;
  v_portfolio uuid;
  n_positions int := 0;
  n_orders int := 0;
  n_trades int := 0;
  n_lessons int := 0;
  n_missions int := 0;
  n_chat int := 0;
  n_posts int := 0;
begin
  if p_user_id is null or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'import payload must be an object' using errcode = '22023';
  end if;

  select migrated_at into v_migrated from public.profiles where user_id = p_user_id for update;
  if not found then
    raise exception 'no profile for this user' using errcode = 'P0002';
  end if;
  if v_migrated is not null then
    return jsonb_build_object('status', 'already_imported', 'migratedAt', v_migrated);
  end if;

  if nullif(btrim(p_payload ->> 'displayName'), '') is not null then
    update public.profiles set display_name = left(btrim(p_payload ->> 'displayName'), 40) where user_id = p_user_id;
  end if;
  update public.profiles set onboarded_at = coalesce(onboarded_at, now()) where user_id = p_user_id;

  insert into public.portfolios (user_id, season, cash_balance, starting_balance, source)
  values (
    p_user_id, 'practice',
    greatest(0, coalesce((p_payload -> 'portfolio' ->> 'cash')::numeric, 100000)),
    coalesce((p_payload -> 'portfolio' ->> 'startingBalance')::numeric, 100000),
    'import'
  )
  on conflict (user_id, season) do nothing
  returning id into v_portfolio;
  if v_portfolio is null then
    -- a portfolio already exists (made on the server): keep it and only add history to it
    select id into v_portfolio from public.portfolios where user_id = p_user_id and season = 'practice';
  else
    insert into public.positions (portfolio_id, user_id, symbol, quantity, avg_cost, opened_at)
    select v_portfolio, p_user_id, x.symbol, x.qty, x."avgCost", x."openedAt"
    from jsonb_to_recordset(coalesce(p_payload -> 'positions', '[]'::jsonb)) as x(symbol text, qty numeric, "avgCost" numeric, "openedAt" timestamptz)
    on conflict (portfolio_id, symbol) do nothing;
    get diagnostics n_positions = row_count;
  end if;

  insert into public.orders (portfolio_id, user_id, client_id, symbol, side, type, role, quantity, limit_price, stop_price, status, fill_price, placed_at, filled_at, source)
  select v_portfolio, p_user_id, x."clientId", x.symbol, x.side, x.type, x.role, x.qty, x."limitPrice", x."stopPrice", x.status, x."fillPrice", x."placedAt", x."filledAt", 'import'
  from jsonb_to_recordset(coalesce(p_payload -> 'orders', '[]'::jsonb)) as x(
    "clientId" text, symbol text, side text, type text, role text, qty numeric, "limitPrice" numeric, "stopPrice" numeric,
    status text, "fillPrice" numeric, "placedAt" timestamptz, "filledAt" timestamptz)
  on conflict (user_id, client_id) do nothing;
  get diagnostics n_orders = row_count;

  insert into public.trades (order_id, portfolio_id, user_id, client_id, symbol, side, role, quantity, price, executed_at, realized_pnl, stop_loss, take_profit, thesis, score, flags, ranked, source)
  select
    (select o.id from public.orders o where o.user_id = p_user_id and o.client_id = x."orderClientId"),
    v_portfolio, p_user_id, x."clientId", x.symbol, x.side, x.role, x.qty, x.price, x."at", x."realizedPnl", x."stopLoss",
    x."takeProfit", x.thesis, x.score, coalesce(x.flags, '[]'::jsonb), false, 'import'
  from jsonb_to_recordset(coalesce(p_payload -> 'trades', '[]'::jsonb)) as x(
    "clientId" text, "orderClientId" text, symbol text, side text, role text, qty numeric, price numeric, "at" timestamptz,
    "realizedPnl" numeric, "stopLoss" numeric, "takeProfit" numeric, thesis text, score smallint, flags jsonb)
  on conflict (user_id, client_id) do nothing;
  get diagnostics n_trades = row_count;

  insert into public.lessons_progress (user_id, lesson_id, quiz_score, completed_at, xp_awarded)
  select p_user_id, x."lessonId", x.quiz, x."completedAt", x.xp
  from jsonb_to_recordset(coalesce(p_payload -> 'lessons', '[]'::jsonb)) as x("lessonId" text, quiz smallint, "completedAt" timestamptz, xp integer)
  on conflict (user_id, lesson_id) do nothing;
  get diagnostics n_lessons = row_count;

  insert into public.missions (user_id, mission_id, progress, completed_at)
  select p_user_id, x."missionId", x.progress, x."completedAt"
  from jsonb_to_recordset(coalesce(p_payload -> 'missions', '[]'::jsonb)) as x("missionId" text, progress integer, "completedAt" timestamptz)
  on conflict (user_id, mission_id) do nothing;
  get diagnostics n_missions = row_count;

  insert into public.chat_messages (user_id, client_id, role, content, sent_at, source)
  select p_user_id, x."clientId", x.role, x.content, x."at", 'import'
  from jsonb_to_recordset(coalesce(p_payload -> 'chat', '[]'::jsonb)) as x("clientId" text, role text, content text, "at" timestamptz)
  on conflict (user_id, client_id) do nothing;
  get diagnostics n_chat = row_count;

  -- posts written in the browser come in as private history: never published by an import
  insert into public.posts (user_id, client_id, kind, body, symbol, status, created_at)
  select p_user_id, x."clientId", x.kind, x.body, x.symbol, 'private', x."at"
  from jsonb_to_recordset(coalesce(p_payload -> 'posts', '[]'::jsonb)) as x("clientId" text, kind text, body text, symbol text, "at" timestamptz)
  on conflict (user_id, client_id) do nothing;
  get diagnostics n_posts = row_count;

  update public.profiles set migrated_at = now() where user_id = p_user_id returning migrated_at into v_migrated;

  insert into public.audit_log (actor_id, action, target, details)
  values (p_user_id, 'account.import', p_user_id::text, jsonb_build_object('trades', n_trades, 'orders', n_orders));

  return jsonb_build_object(
    'status', 'imported', 'migratedAt', v_migrated,
    'counts', jsonb_build_object('positions', n_positions, 'orders', n_orders, 'trades', n_trades, 'lessons', n_lessons,
                                 'missions', n_missions, 'chat', n_chat, 'posts', n_posts)
  );
end $$;
revoke execute on function public.import_local_state(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_local_state(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- AI coach rate limiter: one atomic statement per request. It counts a request only if it is allowed, so a burst of
-- concurrent requests can never get past the limit (the conflicting row is locked by ON CONFLICT DO UPDATE).
-- Days are UTC days. Returns {allowed, reason, remaining, retryAfter}.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.ai_consume(
  p_subject text, p_user_id uuid, p_kind text, p_day_limit integer, p_minute_limit integer, p_global_limit integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_day date := (now() at time zone 'utc')::date;
  v_count int;
  v_minute int;
  v_row public.ai_usage;
  v_global int;
  v_next_day int := ceil(extract(epoch from ((v_day + 1)::timestamp at time zone 'utc') - now()))::int;
begin
  if p_kind not in ('chat', 'review') or p_subject is null or char_length(p_subject) not between 3 and 80 then
    raise exception 'bad rate-limit request' using errcode = '22023';
  end if;
  if coalesce(p_day_limit, 0) < 1 or coalesce(p_minute_limit, 0) < 1 then
    return jsonb_build_object('allowed', false, 'reason', 'disabled', 'remaining', 0, 'retryAfter', v_next_day);
  end if;

  insert into public.ai_usage as u (subject, user_id, day, kind, request_count, minute_start, minute_count, updated_at)
  values (p_subject, p_user_id, v_day, p_kind, 1, v_now, 1, v_now)
  on conflict (subject, day, kind) do update set
    request_count = u.request_count + 1,
    minute_count = case when u.minute_start <= v_now - interval '1 minute' then 1 else u.minute_count + 1 end,
    minute_start = case when u.minute_start <= v_now - interval '1 minute' then v_now else u.minute_start end,
    updated_at = v_now
  where u.request_count < p_day_limit
    and (u.minute_start <= v_now - interval '1 minute' or u.minute_count < p_minute_limit)
  returning u.request_count, u.minute_count into v_count, v_minute;

  if v_count is null then
    select * into v_row from public.ai_usage where subject = p_subject and day = v_day and kind = p_kind;
    if v_row.request_count >= p_day_limit then
      return jsonb_build_object('allowed', false, 'reason', 'day', 'remaining', 0, 'retryAfter', v_next_day);
    end if;
    return jsonb_build_object('allowed', false, 'reason', 'minute', 'remaining', greatest(0, p_day_limit - v_row.request_count),
      'retryAfter', greatest(1, ceil(60 - extract(epoch from (v_now - v_row.minute_start)))::int));
  end if;

  if p_global_limit is not null then
    insert into public.ai_usage_global as g (day, kind, request_count) values (v_day, p_kind, 1)
    on conflict (day, kind) do update set request_count = g.request_count + 1 where g.request_count < p_global_limit
    returning g.request_count into v_global;
    if v_global is null then
      -- the whole service is at today's budget: give this subject's request back
      update public.ai_usage set request_count = request_count - 1, minute_count = greatest(0, minute_count - 1)
      where subject = p_subject and day = v_day and kind = p_kind;
      return jsonb_build_object('allowed', false, 'reason', 'global', 'remaining', 0, 'retryAfter', v_next_day);
    end if;
  end if;

  return jsonb_build_object('allowed', true, 'reason', null, 'remaining', p_day_limit - v_count, 'retryAfter', 0);
end $$;
revoke execute on function public.ai_consume(text, uuid, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_consume(text, uuid, text, integer, integer, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Stripe webhook idempotency. 'new' (first delivery), 'retry' (an earlier attempt died mid-way and its claim went
-- stale, so this one takes over), 'duplicate' (already processed: ignore), 'in_progress' (another attempt is working
-- on it right now: answer non-2xx so Stripe tries again later).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.claim_stripe_event(p_id text, p_type text, p_stale_seconds integer default 300) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_attempts int;
  v_status text;
begin
  insert into public.stripe_events as e (id, type) values (p_id, left(p_type, 100))
  on conflict (id) do update set attempts = e.attempts + 1, claimed_at = now()
  where e.status = 'processing' and e.claimed_at < now() - make_interval(secs => greatest(p_stale_seconds, 30))
  returning e.attempts into v_attempts;
  if v_attempts = 1 then return 'new'; end if;
  if v_attempts > 1 then return 'retry'; end if;
  select status into v_status from public.stripe_events where id = p_id;
  return case when v_status = 'processed' then 'duplicate' else 'in_progress' end;
end $$;
revoke execute on function public.claim_stripe_event(text, text, integer) from public, anon, authenticated;
grant execute on function public.claim_stripe_event(text, text, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Write the plan the webhook read from Stripe. An older read never overwrites a newer one (events arrive out of
-- order and can be processed concurrently). Returns true when the row changed.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.apply_subscription(
  p_user_id uuid, p_customer text, p_subscription text, p_price text, p_plan text, p_status text,
  p_cancel_at_period_end boolean, p_current_period_end timestamptz, p_synced_at timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_changed boolean;
begin
  if p_plan not in ('free', 'premium', 'elite') then
    raise exception 'unknown plan' using errcode = '22023';
  end if;
  insert into public.subscriptions as s (user_id, stripe_customer_id, stripe_subscription_id, price_id, plan, status, cancel_at_period_end, current_period_end, synced_at)
  values (p_user_id, p_customer, p_subscription, p_price, p_plan, left(coalesce(p_status, 'none'), 40), coalesce(p_cancel_at_period_end, false), p_current_period_end, p_synced_at)
  on conflict (user_id) do update set
    stripe_customer_id = coalesce(excluded.stripe_customer_id, s.stripe_customer_id),
    stripe_subscription_id = excluded.stripe_subscription_id,
    price_id = excluded.price_id,
    plan = excluded.plan,
    status = excluded.status,
    cancel_at_period_end = excluded.cancel_at_period_end,
    current_period_end = excluded.current_period_end,
    synced_at = excluded.synced_at
  where s.synced_at is null or s.synced_at < excluded.synced_at
  returning true into v_changed;
  if coalesce(v_changed, false) then
    insert into public.audit_log (actor_id, action, target, details)
    values (null, 'billing.plan', p_user_id::text, jsonb_build_object('plan', p_plan, 'status', p_status));
  end if;
  return coalesce(v_changed, false);
end $$;
revoke execute on function public.apply_subscription(uuid, text, text, text, text, text, boolean, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_subscription(uuid, text, text, text, text, text, boolean, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Leaderboard: only a display name and a process score, only ranked (server-validated) trades, never banned users.
-- Imported trades are never ranked, because anyone can edit their browser's storage.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.leaderboard_rows(p_limit integer default 50)
returns table (display_name text, score numeric, trades bigint, rank bigint)
language sql stable security definer set search_path = '' as $$
  select q.display_name, q.score, q.trades, rank() over (order by q.score desc) as rank
  from (
    select p.display_name, round(avg(t.score)::numeric, 1) as score, count(*) as trades
    from public.trades t
    join public.profiles p on p.user_id = t.user_id
    where t.ranked and not p.is_banned and t.executed_at > now() - interval '30 days'
    group by p.user_id, p.display_name
    having count(*) >= 5
  ) q
  order by q.score desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke execute on function public.leaderboard_rows(integer) from public, anon;
grant execute on function public.leaderboard_rows(integer) to authenticated, service_role;

create view public.leaderboard with (security_invoker = true) as select * from public.leaderboard_rows(50);
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to authenticated, service_role;

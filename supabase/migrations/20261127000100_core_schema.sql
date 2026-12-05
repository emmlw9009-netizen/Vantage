-- Vantage core schema (Task 11). Data model: docs/backend/research-report.md section 8.1, plus the billing, email and
-- rate-limit tables the integrations need.
--
-- Security model, in one paragraph:
--   * Row level security is ON for every table, and every table has explicit policies. Tables the browser must never
--     touch (rate-limit counters, Stripe events, logs) have an explicit "no client access" policy and no grants.
--   * The browser uses the publishable (anon) key and acts as the role `authenticated` once signed in. It can read and
--     write only its own rows, read community rows, and file reports it cannot read back.
--   * Money-like and ranking data (portfolios, positions, orders, trades), the plan, consents' timestamps and counters
--     are written only by our server (service role) or by SECURITY DEFINER functions that only the service role may run.
--   * The `anon` role (signed out) gets nothing at all.
-- Every SECURITY DEFINER function pins `search_path = ''` and names every object with its schema.

-- ---------------------------------------------------------------------------------------------------------------
-- Defaults: new tables and functions in `public` grant nothing to the browser roles unless granted below.
-- (Supabase's own defaults grant ALL to anon and authenticated; RLS would still protect, but grants are a second wall.)
-- ---------------------------------------------------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- profiles: one per auth user. Public columns (name, avatar, role) are readable by signed-in users; private columns
-- (ban flag, onboarding, import marker) are not granted to the browser at all and are read by the server.
-- ---------------------------------------------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Trader' check (char_length(btrim(display_name)) between 1 and 40),
  avatar_url text check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 500)),
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  onboarded_at timestamptz,
  is_banned boolean not null default false,
  migrated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------------------------------------------
-- consents: append-only evidence (terms + 18+, auto-renewal at checkout, marketing email opt-in).
-- The browser may insert its own rows; the timestamp is always the database's own clock.
-- ---------------------------------------------------------------------------------------------------------------
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'auto_renewal', 'marketing_email')),
  terms_version text not null check (char_length(terms_version) between 1 and 40),
  privacy_version text not null check (char_length(privacy_version) between 1 and 40),
  age_confirmed_18 boolean not null default false,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 4096),
  ip text check (ip is null or char_length(ip) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 512),
  accepted_at timestamptz not null default now(),
  constraint consents_terms_need_age check (kind <> 'terms' or age_confirmed_18)
);
create index consents_user_kind on public.consents (user_id, kind, accepted_at desc);

create or replace function public.consents_server_clock() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.accepted_at := now();
  return new;
end $$;
create trigger consents_clock before insert on public.consents for each row execute function public.consents_server_clock();

-- ---------------------------------------------------------------------------------------------------------------
-- Simulated trading. Read own rows; written only by the server (import today, server-validated trading later).
-- user_id is on every row so each policy is a plain equality, and composite keys keep rows inside one portfolio.
-- ---------------------------------------------------------------------------------------------------------------
create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  season text not null default 'practice' check (char_length(season) between 1 and 40),
  cash_balance numeric(16, 2) not null check (cash_balance >= 0),
  starting_balance numeric(16, 2) not null default 100000 check (starting_balance > 0),
  source text not null default 'server' check (source in ('server', 'import')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, season),
  unique (id, user_id)
);
create trigger portfolios_touch before update on public.portfolios for each row execute function public.touch_updated_at();

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.]{0,9}$'),
  quantity numeric(20, 6) not null check (quantity > 0),
  avg_cost numeric(16, 4) not null check (avg_cost > 0),
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (portfolio_id, user_id) references public.portfolios (id, user_id) on delete cascade,
  unique (portfolio_id, symbol)
);
create index positions_user on public.positions (user_id);
create trigger positions_touch before update on public.positions for each row execute function public.touch_updated_at();

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- the id the order had in the browser: the import's duplicate guard
  client_id text not null check (char_length(client_id) between 1 and 64),
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.]{0,9}$'),
  side text not null check (side in ('buy', 'sell')),
  type text not null check (type in ('market', 'limit', 'stop')),
  role text not null default 'entry' check (role in ('entry', 'stop-loss', 'take-profit', 'exit')),
  quantity numeric(20, 6) not null check (quantity > 0),
  limit_price numeric(16, 4) check (limit_price is null or limit_price > 0),
  stop_price numeric(16, 4) check (stop_price is null or stop_price > 0),
  status text not null check (status in ('open', 'filled', 'cancelled')),
  fill_price numeric(16, 4) check (fill_price is null or fill_price > 0),
  placed_at timestamptz not null,
  filled_at timestamptz,
  source text not null default 'server' check (source in ('server', 'import')),
  created_at timestamptz not null default now(),
  foreign key (portfolio_id, user_id) references public.portfolios (id, user_id) on delete cascade,
  unique (user_id, client_id),
  unique (id, user_id)
);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  order_id uuid,
  portfolio_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null check (char_length(client_id) between 1 and 64),
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.]{0,9}$'),
  side text not null check (side in ('buy', 'sell')),
  role text not null default 'entry' check (role in ('entry', 'stop-loss', 'take-profit', 'exit')),
  quantity numeric(20, 6) not null check (quantity > 0),
  price numeric(16, 4) not null check (price > 0),
  executed_at timestamptz not null,
  realized_pnl numeric(16, 2),
  stop_loss numeric(16, 4) check (stop_loss is null or stop_loss > 0),
  take_profit numeric(16, 4) check (take_profit is null or take_profit > 0),
  thesis text check (thesis is null or char_length(thesis) <= 2000),
  score smallint not null check (score between 0 and 100),
  flags jsonb not null default '[]'::jsonb check (jsonb_typeof(flags) = 'array' and pg_column_size(flags) < 16384),
  -- imported trades come from the browser, which anyone can edit: never ranked
  ranked boolean not null default false,
  source text not null default 'server' check (source in ('server', 'import')),
  created_at timestamptz not null default now(),
  foreign key (portfolio_id, user_id) references public.portfolios (id, user_id) on delete cascade,
  foreign key (order_id, user_id) references public.orders (id, user_id),
  unique (user_id, client_id),
  constraint trades_import_unranked check (source <> 'import' or not ranked)
);
create index trades_user_time on public.trades (user_id, executed_at desc);

-- ---------------------------------------------------------------------------------------------------------------
-- Learning progress: the browser may read and write its own rows (as the report specifies).
-- ---------------------------------------------------------------------------------------------------------------
create table public.lessons_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null check (lesson_id ~ '^[a-z0-9-]{1,64}$'),
  quiz_score smallint not null default 0 check (quiz_score between 0 and 100),
  completed_at timestamptz,
  xp_awarded integer not null default 0 check (xp_awarded between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);
create trigger lessons_progress_touch before update on public.lessons_progress for each row execute function public.touch_updated_at();

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mission_id text not null check (mission_id ~ '^[a-z0-9-]{1,64}$'),
  progress integer not null default 0 check (progress between 0 and 1000000),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, mission_id)
);
create trigger missions_touch before update on public.missions for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------------------------------------------
-- Community. Readable by every signed-in user, writable only by the author. Moderation (status) is server-only.
-- ---------------------------------------------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) between 1 and 64),
  kind text not null default 'idea' check (kind in ('idea', 'question', 'win', 'lesson')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  symbol text check (symbol is null or symbol ~ '^[A-Z][A-Z0-9.]{0,9}$'),
  -- 'private': imported from the browser, visible to the author only (imports are never auto-published)
  status text not null default 'visible' check (status in ('visible', 'hidden', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);
create index posts_feed on public.posts (status, created_at desc);
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);
create trigger comments_touch before update on public.comments for each row execute function public.touch_updated_at();

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

-- Reports: anyone signed in can file one; nobody but the server (service role) can read them.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  target_type text not null check (target_type in ('post', 'comment', 'profile', 'ai_reply')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_open on public.reports (status, created_at);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  title text not null check (char_length(title) between 1 and 120),
  rules text not null check (char_length(rules) <= 4000),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- Coach history (private) and the server-side rate limiter.
-- ---------------------------------------------------------------------------------------------------------------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text check (client_id is null or char_length(client_id) between 1 and 64),
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 8000),
  sent_at timestamptz not null default now(),
  source text not null default 'server' check (source in ('server', 'import')),
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);
create index chat_user_time on public.chat_messages (user_id, sent_at);

-- One row per subject per UTC day per kind. subject is 'u:<user id>' when signed in, or 'ip:<keyed hash>' otherwise.
create table public.ai_usage (
  subject text not null check (char_length(subject) between 3 and 80),
  user_id uuid references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('chat', 'review')),
  request_count integer not null default 0 check (request_count >= 0),
  minute_start timestamptz not null default now(),
  minute_count integer not null default 0 check (minute_count >= 0),
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (subject, day, kind)
);
create index ai_usage_user on public.ai_usage (user_id);

-- Optional global daily switch across every user (COACH_GLOBAL_DAILY_LIMIT).
create table public.ai_usage_global (
  day date not null,
  kind text not null check (kind in ('chat', 'review')),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (day, kind)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  target text check (target is null or char_length(target) <= 200),
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) < 8192),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- Billing (Stripe). The plan lives here, written only by the signature-verified webhook (service role).
-- ---------------------------------------------------------------------------------------------------------------
create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique check (stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_subscription_id text check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  price_id text check (price_id is null or char_length(price_id) <= 80),
  plan text not null default 'free' check (plan in ('free', 'premium', 'elite')),
  status text not null default 'none' check (char_length(status) between 1 and 40),
  cancel_at_period_end boolean not null default false,
  current_period_end timestamptz,
  -- when our server last read this state from Stripe: an older read never overwrites a newer one
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();

-- Webhook idempotency: one row per Stripe event id.
create table public.stripe_events (
  id text primary key check (id ~ '^evt_[A-Za-z0-9_]+$'),
  type text not null check (char_length(type) <= 100),
  status text not null default 'processing' check (status in ('processing', 'processed')),
  attempts integer not null default 1,
  received_at timestamptz not null default now(),
  claimed_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ---------------------------------------------------------------------------------------------------------------
-- Email (Resend): preferences with an unguessable one-click unsubscribe token, and a send log that stops duplicates.
-- ---------------------------------------------------------------------------------------------------------------
create table public.email_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- opt-in product news (off until the member ticks it). The one-off welcome email is sent unless the member has
  -- unsubscribed; transactional mail (receipts, renewal and cancellation notices) is always sent.
  product_updates boolean not null default false,
  unsubscribed_at timestamptz,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger email_preferences_touch before update on public.email_preferences for each row execute function public.touch_updated_at();

create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('welcome', 'receipt', 'cancellation', 'auto_renewal', 'payment_failed')),
  ref text not null check (char_length(ref) between 1 and 200),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  provider_id text,
  created_at timestamptz not null default now(),
  unique (kind, ref)
);

-- Proof that a deletion request was honoured, without keeping who it was: a keyed hash of the user id and the date.
create table public.deletion_log (
  id uuid primary key default gen_random_uuid(),
  subject_hash text not null check (char_length(subject_hash) = 64),
  had_subscription boolean not null default false,
  deleted_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- New auth user -> profile, email preferences and a free subscription row.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.email_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.subscriptions (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Used inside policies, so it must run for `authenticated`; it reveals only one boolean about the caller.
create or replace function public.is_banned(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_banned from public.profiles p where p.user_id = p_user), false);
$$;
revoke execute on function public.is_banned(uuid) from public, anon;
grant execute on function public.is_banned(uuid) to authenticated, service_role;

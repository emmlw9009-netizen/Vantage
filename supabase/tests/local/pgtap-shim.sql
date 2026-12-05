-- LOCAL TEST HARNESS ONLY. A tiny stand-in for the handful of pgTAP functions supabase/tests/rls.test.sql uses, for
-- machines without the pgTAP extension. `supabase test db` uses the real pgTAP and never loads this file.
-- Output follows TAP: "ok N - ..." or "not ok N - ...".
create or replace function extensions._tap_ok(pass boolean, description text) returns text language plpgsql as $$
declare n int;
begin
  select coalesce(max(r.n), 0) + 1 into n from __tap_results r;
  insert into __tap_results values (n, coalesce(pass, false), description);
  return case when coalesce(pass, false) then 'ok ' else 'not ok ' end || n || ' - ' || coalesce(description, '');
end $$;

create or replace function extensions.plan(planned int) returns text language plpgsql as $$
begin
  create temp table if not exists __tap_results (n int, pass boolean, description text);
  grant all on __tap_results to public;
  perform set_config('tap.planned', planned::text, false);
  return '1..' || planned;
end $$;

create or replace function extensions.ok(pass boolean, description text) returns text language sql as $$
  select extensions._tap_ok(pass, description)
$$;

create or replace function extensions.is(have anyelement, want anyelement, description text) returns text language plpgsql as $$
begin
  if have is not distinct from want then return extensions._tap_ok(true, description); end if;
  return extensions._tap_ok(false, description || format(' (have %s, want %s)', have, want));
end $$;

create or replace function extensions.throws_ok(query text, errcode char(5), errmsg text, description text) returns text language plpgsql as $$
begin
  begin
    execute query;
  exception when others then
    if (throws_ok.errcode is null or sqlstate = throws_ok.errcode) and (errmsg is null or sqlerrm = errmsg) then
      return extensions._tap_ok(true, description);
    end if;
    return extensions._tap_ok(false, description || format(' (threw %s: %s)', sqlstate, sqlerrm));
  end;
  return extensions._tap_ok(false, description || ' (no error)');
end $$;

create or replace function extensions.lives_ok(query text, description text) returns text language plpgsql as $$
begin
  begin
    execute query;
  exception when others then
    return extensions._tap_ok(false, description || format(' (threw %s: %s)', sqlstate, sqlerrm));
  end;
  return extensions._tap_ok(true, description);
end $$;

create or replace function extensions.finish() returns setof text language plpgsql as $$
declare planned int := nullif(current_setting('tap.planned', true), '')::int; ran int; failed int;
begin
  select count(*), count(*) filter (where not pass) into ran, failed from __tap_results;
  if planned is not null and planned <> ran then
    return next format('not ok - planned %s tests but ran %s', planned, ran);
  end if;
  if failed > 0 then return next format('# Looks like you failed %s test(s) of %s', failed, ran); end if;
end $$;
grant execute on all functions in schema extensions to public;

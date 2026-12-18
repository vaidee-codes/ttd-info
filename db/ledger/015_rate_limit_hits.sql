-- Licence requests the rate limiter refused, counted per minute and endpoint.
-- On 2026-11-30 the Vercel Firewall rule refused ~3,000 activations in 50 min
-- and nothing alerted: every monitor only looked at 5xx. health-watch reads
-- this table and emails when refusals spike. 'limiter-error' counts the times
-- the limiter itself failed (we answer 503 then, also a refused customer).

create table if not exists public.rate_limit_hits (
  bucket  timestamptz not null,
  scope   text not null check (char_length(scope) <= 40),
  hits    integer not null default 0,
  primary key (bucket, scope)
);

alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from anon, authenticated;

create or replace function public.note_rate_limit_hit(p_scope text)
returns void
language sql
as $$
  insert into public.rate_limit_hits (bucket, scope, hits)
  values (date_trunc('minute', now()), left(coalesce(p_scope, 'unknown'), 40), 1)
  on conflict (bucket, scope) do update set hits = public.rate_limit_hits.hits + 1;
$$;

revoke execute on function public.note_rate_limit_hit(text) from public, anon, authenticated;
grant execute on function public.note_rate_limit_hit(text) to service_role;

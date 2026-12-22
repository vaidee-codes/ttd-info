-- Paid Dodo payments (Jul–Nov 2026, before the Razorpay/Cashfree ledger took
-- over), so /ops reports can show all-time revenue. Filled by
-- scripts/import-dodo-payments.mjs, which is safe to re-run (upsert by payment id).
-- Only succeeded payments are stored; a full refund keeps the row with refunded = true.

create table if not exists public.dodo_payments (
  payment_id        text primary key,
  paid_at           timestamptz not null,
  kind              text not null check (kind in ('pass', 'supporter')),
  plan              text,
  currency          text not null,
  amount_minor      integer not null check (amount_minor >= 0),
  amount_paise      integer not null check (amount_paise >= 0),
  refunded          boolean not null default false,
  email             text,
  licence_key_id    text,
  imported_at       timestamptz not null default now()
);

create index if not exists dodo_payments_paid_at on public.dodo_payments (paid_at);

alter table public.dodo_payments enable row level security;
revoke all on public.dodo_payments from anon, authenticated;

#!/usr/bin/env node
// Copies every paid Dodo payment into the ledger's dodo_payments table, so /ops
// reports can count Dodo sales in revenue. Reads Dodo (GET only) and upserts by
// payment id, so it is safe to re-run after any later Dodo sale or refund.
//   node scripts/import-dodo-payments.mjs [--dry-run]
// Creates the table first if needed (migration 016, idempotent), in the same transaction.
// Needs ~/.dodoenv (live Dodo API key) and ~/.dbpassword (ledger Postgres).
// Prints totals only; no customer details are printed.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { planByProductId, SUPPORTER_PRODUCT_ID } from '../api/_dodo.mjs';

// A few dozen overseas buyers paid in their own currency (about ₹1,800 in all).
// Converted at approximate Aug–Sep 2026 rates; INR payments are exact.
const INR_PER_UNIT = { INR: 1, USD: 87, AUD: 57, CAD: 63, GBP: 117, SGD: 67, EUR: 101 };

const dry = process.argv.includes('--dry-run');
const firstLine = (file) => readFileSync(homedir() + '/' + file, 'utf8').split('\n').find((l) => l.trim()).replace(/^[^=]*=\s*/, '').replace(/^"|"$/g, '').trim();
const KEY = firstLine('.dodoenv');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function listAll(path) {
  const items = [];
  for (let page = 0; ; page++) {
    let json = null;
    for (let attempt = 0; attempt < 6 && !json; attempt++) {
      const r = await fetch(`https://live.dodopayments.com/${path}?page_size=100&page_number=${page}`, {
        headers: { Authorization: 'Bearer ' + KEY }, signal: AbortSignal.timeout(20000)
      }).catch(() => null);
      if (r && r.ok) json = await r.json();
      else if (r && r.status !== 429 && r.status < 500) throw new Error(`${path} → ${r.status}`);
      else await sleep(1000 * 2 ** attempt);
    }
    if (!json) throw new Error(`${path} page ${page} kept failing`);
    items.push(...json.items);
    if (json.items.length < 100) return items;
    await sleep(150);
  }
}

const payments = (await listAll('payments')).filter((p) => p.status === 'succeeded');
const keyByPayment = new Map((await listAll('license_keys')).map((k) => [k.payment_id, k]));

const rows = [];
const skipped = [];
for (const p of payments) {
  const key = keyByPayment.get(p.payment_id);
  const supporter = !!p.subscription_id || (key && key.product_id === SUPPORTER_PRODUCT_ID);
  const plan = supporter ? 'supporter' : (key && planByProductId(key.product_id) || {}).code || null;
  const rate = INR_PER_UNIT[p.currency];
  if (!rate) { skipped.push(p.currency); continue; }
  rows.push({
    payment_id: p.payment_id,
    paid_at: p.created_at,
    kind: supporter ? 'supporter' : 'pass',
    plan,
    currency: p.currency,
    amount_minor: Number(p.total_amount || 0),
    amount_paise: Math.round(Number(p.total_amount || 0) * rate),
    refunded: p.refund_status === 'full',
    email: (p.customer && p.customer.email) || null,
    licence_key_id: (key && key.id) || null
  });
}

const lit = (v) => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const cols = ['payment_id', 'paid_at', 'kind', 'plan', 'currency', 'amount_minor', 'amount_paise', 'refunded', 'email', 'licence_key_id'];
const migration = readFileSync(new URL('../db/ledger/016_dodo_payments.sql', import.meta.url), 'utf8');
const sql = ['begin;', migration];
for (let i = 0; i < rows.length; i += 500) {
  sql.push(`insert into public.dodo_payments (${cols.join(', ')}) values\n` + rows.slice(i, i + 500).map((r) => '(' + cols.map((c) => lit(r[c])).join(', ') + ')').join(',\n') +
    `\non conflict (payment_id) do update set ${cols.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')}, imported_at = now();`);
}
sql.push(`select count(*) as rows, sum(amount_paise) filter (where not refunded) as paise from public.dodo_payments;`);
sql.push(dry ? 'rollback;' : 'commit;');

const password = firstLine('.dbpassword');
const conn = 'host=aws-0-ap-south-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.nfjpzkkqcfgvopijnxtj sslmode=require';
const r = spawnSync('psql', [conn, '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A'], { input: sql.join('\n'), env: { ...process.env, PGPASSWORD: password }, encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stderr.split('\n').slice(-5).join('\n')); process.exit(1); }

const kept = rows.filter((x) => !x.refunded);
const tally = (f) => kept.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
console.log(JSON.stringify({
  mode: dry ? 'dry-run (rolled back)' : 'applied',
  paid_payments: rows.length,
  refunded: rows.length - kept.length,
  counted: kept.length,
  revenue_inr: Math.round(kept.reduce((t, x) => t + x.amount_paise, 0)) / 100,
  by_plan: tally((x) => x.plan || 'unknown'),
  by_currency: tally((x) => x.currency),
  skipped_unknown_currency: skipped,
  first: rows.map((x) => x.paid_at).sort()[0],
  last: rows.map((x) => x.paid_at).sort().at(-1),
  ledger_after: r.stdout.trim()
}, null, 2));

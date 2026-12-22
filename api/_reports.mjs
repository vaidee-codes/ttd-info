import { PLANS } from './_dodo.mjs';
import { countRows, selectAll } from './_ledger.mjs';

// Operations reports. Read-only, and built from the ledger alone: Keygen (the
// one-worker VPS that serves every refresh) is never queried. Every licence
// issued since the cutover has a ledger row — online orders (any gateway) and offline
// sales/grants — so the ledger is the complete record of new licences. Sales made
// on Dodo (Jul–Nov 2026) are copied into dodo_payments by
// scripts/import-dodo-payments.mjs and count as their own source, "dodo".

const IST_MS = 330 * 60 * 1000; // India has no daylight saving: always UTC+5:30
const DAY_MS = 86400000;
export const MAX_CUSTOM_DAYS = 400;
// The ledger starts with the Razorpay/Keygen build (Sept 2026), so "all time"
// is everything from the start of that financial year.
const ALL_TIME_START = Date.UTC(2026, 3, 1) - IST_MS;
export const RANGES = ['today', 'yesterday', '7d', '30d', '90d', 'month', 'last_month', 'fy', 'all', 'custom'];
export const MODES = ['live', 'test', 'all'];

const istParts = (ms) => {
  const d = new Date(ms + IST_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours() };
};
const istMs = (y, m, d = 1) => Date.UTC(y, m, d) - IST_MS;
const istMidnight = (ms) => Math.floor((ms + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
const pad = (n) => String(n).padStart(2, '0');
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(value) {
  const m = DATE.exec(String(value || ''));
  if (!m) return null;
  const ms = istMs(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const back = istParts(ms);
  return back.y === Number(m[1]) && back.m === Number(m[2]) - 1 && back.d === Number(m[3]) ? ms : null;
}

// Returns { key, from, to, bucket } (from inclusive, to exclusive, epoch ms),
// or null when the request is not a valid range.
export function resolveRange({ range, from, to } = {}, now = Date.now()) {
  const today = istMidnight(now);
  const p = istParts(now);
  const fyStartYear = p.m >= 3 ? p.y : p.y - 1;
  const spans = {
    today: [today, now],
    yesterday: [today - DAY_MS, today],
    '7d': [today - 6 * DAY_MS, now],
    '30d': [today - 29 * DAY_MS, now],
    '90d': [today - 89 * DAY_MS, now],
    month: [istMs(p.y, p.m), now],
    last_month: [istMs(p.y, p.m - 1), istMs(p.y, p.m)],
    fy: [istMs(fyStartYear, 3), now],
    all: [Math.min(ALL_TIME_START, now), now]
  };
  let span = spans[range];
  if (range === 'custom') {
    const start = parseDate(from);
    const endDay = parseDate(to);
    if (start === null || endDay === null || endDay < start) return null;
    if ((endDay - start) / DAY_MS + 1 > MAX_CUSTOM_DAYS) return null;
    span = [start, Math.min(endDay + DAY_MS, Math.max(now, start))];
  }
  if (!span) return null;
  const days = (span[1] - span[0]) / DAY_MS;
  return { key: range, from: span[0], to: span[1], bucket: days <= 1 ? 'hour' : days <= 92 ? 'day' : 'month' };
}

export function bucketOf(ms, bucket) {
  const p = istParts(ms);
  const day = `${p.y}-${pad(p.m + 1)}-${pad(p.d)}`;
  if (bucket === 'hour') return `${day} ${pad(p.h)}:00`;
  if (bucket === 'day') return day;
  return `${p.y}-${pad(p.m + 1)}`;
}

// Every bucket in [from, to), so the chart shows quiet periods as zero.
export function bucketsBetween(from, to, bucket) {
  const keys = [];
  let ms = bucket === 'hour' ? Math.floor((from + IST_MS) / 3600000) * 3600000 - IST_MS : bucket === 'day' ? istMidnight(from) : (() => { const p = istParts(from); return istMs(p.y, p.m); })();
  while (ms < to && keys.length < 1000) {
    keys.push(bucketOf(ms, bucket));
    if (bucket === 'hour') ms += 3600000;
    else if (bucket === 'day') ms += DAY_MS;
    else { const p = istParts(ms); ms = istMs(p.y, p.m + 1); }
  }
  return keys;
}

const between = (column, from, to) => [[column, 'gte.' + new Date(from).toISOString()], [column, 'lt.' + new Date(to).toISOString()]];
const modeFilter = (mode) => mode === 'live' ? [['razorpay_mode', 'eq.live']] : mode === 'test' ? [['razorpay_mode', 'neq.live']] : [];
const planLabel = (plan) => (PLANS[plan] && PLANS[plan].label) || (plan === 'supporter' ? 'Supporter (monthly)' : plan) || 'unknown';

// "Srisailam", "srisailam " and "SRISAILAM" are one answer; shown as first written.
function templeCounts(feedback) {
  const groups = new Map();
  for (const f of feedback) {
    const text = String(f.other_temple || '').trim();
    if (!text) continue;
    const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const g = groups.get(key) || { key: text, count: 0 };
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

// Reads the ledger one query at a time (never in parallel), so a report holds
// at most one ledger connection and checkout/refresh traffic is unaffected.
export async function buildReport(span, mode) {
  const truncated = [];
  const read = async (table, query, order) => {
    const result = await selectAll(table, query, { order });
    if (result.truncated) truncated.push(table);
    return result.rows;
  };

  const paid = await read('orders', [['select', 'id,plan,amount_paise,quantity,discount_pct,status,razorpay_mode,paid_at,email'],
    ...between('paid_at', span.from, span.to), ['status', 'in.(paid,fulfilled)'], ...modeFilter(mode)], 'paid_at.asc,id.asc');
  const started = await read('orders', [['select', 'status,created_at'], ...between('created_at', span.from, span.to), ...modeFilter(mode)], 'created_at.asc,id.asc');
  const offline = await read('offline_sales', [['select', 'id,kind,method,plan,amount_inr,activations,email,reference,created_at'],
    ...between('created_at', span.from, span.to), ['status', 'eq.provisioned']], 'created_at.asc,id.asc');
  // Dodo sales were all real money: none in a test-only report. Full refunds are left out.
  // A ledger without the table yet (migration 016 not applied) answers 404: report without Dodo.
  let dodoMissing = false;
  const dodoPaid = mode === 'test' ? [] : await read('dodo_payments', [['select', 'payment_id,paid_at,kind,plan,currency,amount_minor,amount_paise,email'],
    ...between('paid_at', span.from, span.to), ['refunded', 'eq.false']], 'paid_at.asc,payment_id.asc')
    .catch((error) => { if (error && error.status === 404) { dodoMissing = true; return []; } throw error; });
  const emails = await read('email_outbox', [['select', 'status,kind,provider'], ...between('created_at', span.from, span.to)], 'created_at.asc,id.asc');
  const audits = await read('audit_events', [['select', 'action'], ...between('at', span.from, span.to)], 'at.asc,id.asc');
  const feedbackRows = await read('purchase_feedback', [['select', 'order_id,other_temple,heard_from,heard_from_detail,updated_at'],
    ...between('updated_at', span.from, span.to)], 'updated_at.desc,order_id.asc');
  // The order each answer belongs to (buyer email, pass, live/test), a hundred ids per read.
  const feedbackOrders = new Map();
  const ids = [...new Set(feedbackRows.map((f) => f.order_id))];
  for (let i = 0; i < ids.length; i += 100) {
    for (const o of await read('orders', [['select', 'id,email,plan,razorpay_mode'], ['id', 'in.(' + ids.slice(i, i + 100).join(',') + ')']], 'id.asc')) feedbackOrders.set(o.id, o);
  }
  const feedback = feedbackRows.map((f) => ({ ...f, order: feedbackOrders.get(f.order_id) || {} }))
    .filter((f) => mode === 'all' || (mode === 'live' ? f.order.razorpay_mode === 'live' : f.order.razorpay_mode !== 'live'))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const invoicesIssued = await countRows('invoices', between('issued_at', span.from, span.to));
  const emailBacklog = await countRows('email_outbox', [['status', 'eq.queued']]);
  const onRecord = await read('licence_authority', [['select', 'source'], ['source', 'neq.dodo-migrated']], 'key_hash.asc');
  const dodoMigrated = await countRows('licence_authority', [['source', 'eq.dodo-migrated']]);

  const seriesKeys = bucketsBetween(span.from, span.to, span.bucket);
  const series = new Map(seriesKeys.map((k) => [k, { bucket: k, online: 0, dodo: 0, offline: 0, grant: 0, revenue_paise: 0, dodo_revenue_paise: 0 }]));
  const point = (ts) => series.get(bucketOf(Date.parse(ts), span.bucket));
  const plans = {};
  const planRow = (plan) => (plans[plan] ||= { plan, label: planLabel(plan), licences: 0, passes: 0, revenue_paise: 0 });
  const licences = [];

  for (const o of paid) {
    const quantity = Number(o.quantity || 1);
    const amount = Number(o.amount_paise || 0);
    const row = planRow(o.plan);
    row.licences += 1; row.passes += quantity; row.revenue_paise += amount;
    const pt = point(o.paid_at);
    if (pt) { pt.online += 1; pt.revenue_paise += amount; }
    licences.push({ at: o.paid_at, source: 'online', plan: o.plan, passes: quantity, amount_paise: amount, email: o.email || null,
      detail: [o.discount_pct ? o.discount_pct + '% bulk discount' : '', o.status === 'paid' ? 'licence pending' : '', o.razorpay_mode !== 'live' ? 'test mode' : '']
        .filter(Boolean).join(' · ') });
  }
  for (const s of offline) {
    const passes = Number(s.activations || 1);
    const amount = s.kind === 'paid' ? Number(s.amount_inr || 0) * 100 : 0;
    const row = planRow(s.plan);
    row.licences += 1; row.passes += passes; row.revenue_paise += amount;
    const pt = point(s.created_at);
    if (pt) { pt[s.kind === 'grant' ? 'grant' : 'offline'] += 1; pt.revenue_paise += amount; }
    licences.push({ at: s.created_at, source: s.kind === 'grant' ? 'grant' : 'offline', plan: s.plan, passes, amount_paise: amount,
      email: s.email || null, detail: [s.method.toUpperCase(), s.reference].filter(Boolean).join(' · ') });
  }
  for (const d of dodoPaid) {
    const amount = Number(d.amount_paise || 0);
    const row = planRow(d.plan || (d.kind === 'supporter' ? 'supporter' : null));
    row.revenue_paise += amount;
    const pt = point(d.paid_at);
    if (pt) { pt.revenue_paise += amount; pt.dodo_revenue_paise += amount; }
    // A supporter payment is a donation (or its monthly renewal), not a new pass.
    if (d.kind !== 'pass') continue;
    row.licences += 1; row.passes += 1;
    if (pt) pt.dodo += 1;
    licences.push({ at: d.paid_at, source: 'dodo', plan: d.plan, passes: 1, amount_paise: amount, email: d.email || null,
      detail: [d.payment_id, d.currency !== 'INR' ? `${d.currency} ${(Number(d.amount_minor) / 100).toFixed(2)}, converted` : ''].filter(Boolean).join(' · ') });
  }
  licences.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const sum = (rows, f) => rows.reduce((t, r) => t + f(r), 0);
  const paidOffline = offline.filter((s) => s.kind === 'paid');
  const grants = offline.filter((s) => s.kind === 'grant');
  const onlineRevenue = sum(paid, (o) => Number(o.amount_paise || 0));
  const offlineRevenue = sum(paidOffline, (s) => Number(s.amount_inr || 0) * 100);
  const dodoRevenue = sum(dodoPaid, (d) => Number(d.amount_paise || 0));
  const dodoPasses = dodoPaid.filter((d) => d.kind === 'pass');
  const onlineOrders = paid.length + dodoPaid.length;
  const countBy = (rows, f) => Object.entries(rows.reduce((acc, r) => { const k = f(r) || 'unknown'; acc[k] = (acc[k] || 0) + 1; return acc; }, {}))
    .map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  const completed = started.filter((o) => o.status !== 'created').length;

  return {
    range: { key: span.key, from: new Date(span.from).toISOString(), to: new Date(span.to).toISOString(), bucket: span.bucket },
    mode,
    generated_at: new Date().toISOString(),
    licences: {
      total: paid.length + dodoPasses.length + offline.length,
      online: paid.length,
      dodo: dodoPasses.length,
      offline: paidOffline.length,
      grant: grants.length,
      passes: sum(paid, (o) => Number(o.quantity || 1)) + dodoPasses.length + sum(offline, (s) => Number(s.activations || 1)),
      multi_pass: paid.filter((o) => Number(o.quantity || 1) > 1).length + offline.filter((s) => Number(s.activations || 1) > 1).length,
      awaiting_licence: paid.filter((o) => o.status === 'paid').length
    },
    revenue: {
      total_paise: onlineRevenue + dodoRevenue + offlineRevenue,
      online_paise: onlineRevenue,
      dodo_paise: dodoRevenue,
      offline_paise: offlineRevenue,
      // Online orders on any gateway, Dodo included (supporter payments too).
      online_orders: onlineOrders,
      dodo_orders: dodoPaid.length,
      supporter_payments: dodoPaid.length - dodoPasses.length,
      average_order_paise: onlineOrders ? Math.round((onlineRevenue + dodoRevenue) / onlineOrders) : 0
    },
    checkouts: { started: started.length, completed, abandoned: started.length - completed },
    plans: Object.values(plans).sort((a, b) => (PLANS[a.plan] ? PLANS[a.plan].days : 1e9) - (PLANS[b.plan] ? PLANS[b.plan].days : 1e9) || String(a.plan).localeCompare(String(b.plan))),
    offline_methods: countBy(paidOffline, (s) => s.method),
    emails: { by_status: countBy(emails, (e) => e.status), by_provider: countBy(emails.filter((e) => e.status === 'sent'), (e) => e.provider), queued_now: emailBacklog },
    invoices_issued: invoicesIssued,
    ops_activity: countBy(audits, (a) => a.action),
    feedback: {
      answers: feedback.length,
      heard_from: countBy(feedback.filter((f) => f.heard_from), (f) => f.heard_from),
      temples: templeCounts(feedback),
      recent: feedback.map((f) => ({ at: f.updated_at, email: f.order.email || null, plan: f.order.plan || null,
        other_temple: f.other_temple || null, heard_from: f.heard_from || null, heard_from_detail: f.heard_from_detail || null }))
    },
    on_record: { dodo_migrated: dodoMigrated, ...Object.fromEntries(countBy(onRecord, (r) => r.source).map((x) => [x.key, x.count])) },
    series: [...series.values()],
    recent: licences,
    truncated,
    dodo_missing: dodoMissing
  };
}

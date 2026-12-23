// Collects the figures shown on /live. TTD's own publications come first; two
// partner sites fill the gaps, with the owner's permission to reuse them.
//
// Rules this file keeps:
// - every reading carries its source and the time that source gave it;
// - readings from different sources are never averaged or merged;
// - nothing is counted up or down between readings;
// - only numbers, dates and known status words are taken from partner feeds,
//   never their free text or links.
import { fetchTtdSsdStatus, OFFICIAL_TTD_STATUS_URL } from './_ttd-ssd.mjs';

const NEWS = 'https://news.tirumala.org';
const POSTS = `${NEWS}/wp-json/wp/v2/posts`;
export const DAILY_URL = `${POSTS}?search=Total+pilgrims+who+had+darshan+on&per_page=31&orderby=date&_fields=id,date,title,link,content`;
export const NOTICES_URL = `${POSTS}?per_page=50&_fields=id,date,title,link`;
export const TTDSEVA_URL = 'https://ttdseva.org/tirupati-crowd-today-darshan-timings-queue-tirumala/api.json';
export const TIRUMALAINFO_URL = 'https://tirumalainfo.com/save-status.php';

export const SOURCES = {
  'ttd-news': { name: 'TTD News', kind: 'official', url: `${NEWS}/` },
  'ttd-home': { name: 'TTD website', kind: 'official', url: OFFICIAL_TTD_STATUS_URL },
  ttdseva: { name: 'ttdseva.org', kind: 'partner', url: 'https://ttdseva.org/tirupati-crowd-today-darshan-timings-queue-tirumala/' },
  tirumalainfo: { name: 'tirumalainfo.com', kind: 'partner', url: 'https://tirumalainfo.com/tirumala-live-status.php' }
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// Older than this, a reading is no longer "now" and is left out.
const MAX_AGE = { wait: 6 * HOUR, count: 3 * HOUR, officialWait: 26 * HOUR, rooms: 6 * HOUR, page: HOUR };
// When a source stumbles, its last good answer is reused for this long. The age
// limits above still apply, so an old figure cannot come back as a current one.
const REUSE_MS = 30 * MINUTE;
const USER_AGENT = 'TTD-Info/1.0 (+https://ttd-autofill.com/live)';

const istDate = (ms) => new Date(ms + 5.5 * HOUR).toISOString().slice(0, 10);
const obj = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const list = (value) => (Array.isArray(value) ? value : []);

export function plainText(html) {
  return String(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([\da-f]{1,6});/gi, (m, code) => codePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d{1,7});/g, (m, code) => codePoint(Number(code)))
    .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ').trim();
}
function codePoint(code) {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
}

function whole(value, max = 1_000_000) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const text = String(value).replace(/[,\s]/g, '');
  if (!/^\d+$/.test(text)) return null;
  const number = Number(text);
  return number <= max ? number : null;
}

function civilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null;
}

// 'YYYY-MM-DD HH:MM[:SS]' in India time -> ISO instant.
export function istInstant(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/);
  if (!match || !civilDate(match[1])) return null;
  const date = new Date(`${match[1]}T${match[2]}:${match[3] || '00'}+05:30`);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

function unixInstant(value) {
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds > 1_700_000_000 && seconds < 4_000_000_000
    ? new Date(seconds * 1000).toISOString() : null;
}

export function recent(iso, now, maxAge) {
  const at = Date.parse(iso || '');
  return Number.isFinite(at) && at <= now + 10 * MINUTE && now - at <= maxAge;
}

// Hours, as a range. Rejects zero, reversed and impossible values.
function hours(from, to = from) {
  const low = whole(from, 72);
  const high = whole(to, 72);
  return low === null || !high || low > high ? null : { from: low, to: high };
}

const officialNewsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'news.tirumala.org' ? url.href : null;
  } catch { return null; }
};

/* ---------- TTD News: the morning darshan report ---------- */

export function parseDailyReport(post) {
  const title = plainText(post?.title?.rendered);
  const head = title.match(/darshan on (\d{1,2})\.(\d{1,2})\.(\d{4})\s*:\s*([\d,]+)/i);
  const publishedAt = istInstant(post?.date);
  if (!head || !publishedAt) return null;
  const date = civilDate(`${head[3]}-${head[2].padStart(2, '0')}-${head[1].padStart(2, '0')}`);
  const pilgrims = whole(head[4], 300_000);
  // The report covers the day before it is posted. A larger gap is a typing slip.
  const gap = date ? Date.parse(publishedAt) - Date.parse(`${date}T00:00:00+05:30`) : -1;
  if (!pilgrims || gap < 0 || gap > 4 * DAY) return null;

  const text = plainText(post?.content?.rendered);
  const figure = (label, unit = '') => {
    const match = text.match(new RegExp(`${label}\\s*[:.…\\s]*\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}`, 'i'));
    const value = match ? Number(match[1].replace(/,/g, '')) : NaN;
    return Number.isFinite(value) ? value : null;
  };
  // "Waiting Compartments..Outside line at Silathoranam. Approx. Darshan Time …20 H."
  const now = text.match(/Waiting\s+Compartments\s*[.…:\s]*(.*?)\s*Approx/i)?.[1]?.replace(/[.\s]+$/, '') ?? '';
  const compartments = /^\d{1,2}$/.test(now) ? Number(now) : null;
  const outside = now.match(/^out\s?side line at ([A-Za-z ]{3,40})$/i);
  const tail = text.match(/Approx\.?\s*Dars?h?an\s+Time(.*)$/i)?.[1] ?? '';
  const wait = [...tail.matchAll(/(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*H\b/gi)].at(-1);

  return {
    date,
    pilgrims,
    tonsures: figure('Tonsures'),
    hundiCrore: figure('Hundi kanukalu', 'CR'),
    ladduLakh: figure('Laddu sale', 'Lac'),
    mealsLakh: figure('Annaprasadam', 'Lac'),
    compartments,
    outsideLineAt: outside ? outside[1].trim() : null,
    directLine: /direct line/i.test(now),
    wait: wait ? hours(wait[1], wait[2] || wait[1]) : null,
    publishedAt,
    url: officialNewsUrl(post?.link)
  };
}

export function parseDailyReports(posts) {
  const byDate = new Map();
  for (const post of list(posts)) {
    const report = parseDailyReport(post);
    if (report && !(byDate.get(report.date)?.publishedAt > report.publishedAt)) byDate.set(report.date, report);
  }
  if (!byDate.size) throw new Error('No daily darshan report could be read');
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/* ---------- TTD News: notices that change a pilgrim's plans ---------- */

const PLAN_WORDS = /\b(darshans?|darshanam|tokens?|ssd|tickets?|quota|cancel\w*|suspend\w*|resum\w*|accommodation|rooms?|footpath|ghat|queue|rush|online|booking|closed|closure|eclipse|advisory)\b/i;
// Staff and ceremony reports that only mention darshan in passing.
const NOT_PLANS = /\b(employees|inspects?|appreciates?|donat\w+|blesses|offers? prayers)\b/i;

export function parseNotices(posts, now, limit = 5) {
  const notices = [];
  for (const post of list(posts)) {
    // Titles run "ENGLISH _ TELUGU".
    const title = plainText(post?.title?.rendered).split(/\s+_\s*/)[0].trim();
    const url = officialNewsUrl(post?.link);
    const publishedAt = istInstant(post?.date);
    if (!title || title.length > 200 || !url || !/[A-Za-z]{3}/.test(title)) continue;
    if (/^total pilgrims who had darshan/i.test(title) || !PLAN_WORDS.test(title) || NOT_PLANS.test(title)) continue;
    if (!recent(publishedAt, now, 7 * DAY)) continue;
    notices.push({ title, url, publishedAt });
  }
  return notices.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);
}

/* ---------- ttdseva.org ---------- */

const TOKEN_STATES = { cancelled: 'stopped', suspended: 'stopped', not_issued: 'not-started', issuing: 'issuing', quota_completed: 'finished' };
const QUOTA_NAMES = {
  rs300_sed: '₹300 Special Entry Darshan',
  srivani: 'SRIVANI Trust darshan',
  senior_disabled: 'Senior citizens and differently-abled',
  angapradakshinam: 'Angapradakshinam tokens',
  arjitha_edip: 'Arjitha Seva Electronic DIP',
  arjitha_seva: 'Arjitha Sevas (Kalyanotsavam and others)',
  virtual_seva: 'Virtual sevas',
  srivari_seva: 'Srivari Seva',
  accommodation: 'Rooms in Tirumala and Tirupati'
};
const ROOM_NAMES = { offline_a: '₹50 and ₹100 rooms', offline_b: '₹1,000 and ₹1,500 rooms' };
const month = (value) => (typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null);
const relays = (item) => (item?.source === 'TTD on X' ? 'TTD on X' : null);

export function parseTtdseva(data, now) {
  const crowd = obj(data?.crowd);
  const at = istInstant(crowd.lastUpdated);
  if (!recent(at, now, MAX_AGE.page)) throw new Error('ttdseva.org feed is missing or out of date');
  const today = istDate(now);

  const sarva = list(crowd.darshanCards).find((card) => card?.key === 'sarva');
  const span = sarva?.open === true && sarva.unit === 'Hours' && typeof sarva.wait === 'string'
    ? sarva.wait.match(/^(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?$/) : null;
  const wait = span ? hours(span[1], span[2] || span[1]) : null;

  const relay = obj(obj(data?.daily).sarva_wait_today);
  const relayWait = relays(relay) ? hours(relay.hours_min, relay.hours_max) : null;
  const relayAt = istInstant(relay.as_of);

  const tokens = {};
  for (const token of list(obj(data?.ssd).tokens)) {
    const key = { ssd: 'ssd', divya: 'divya' }[token?.category];
    const issue = obj(token?.issued_today);
    const state = TOKEN_STATES[issue.status];
    if (!key || !state || civilDate(issue.issued_on) !== today) continue;
    const availableAt = istInstant(issue.available_at);
    tokens[key] = {
      state,
      darshanDate: civilDate(issue.for_darshan),
      left: state === 'issuing' && recent(availableAt, now, MAX_AGE.count) ? whole(issue.available) : null,
      leftAt: state === 'issuing' && recent(availableAt, now, MAX_AGE.count) ? availableAt : null,
      asOf: istInstant(obj(data?.ssd).as_of) || at,
      source: 'ttdseva'
    };
  }

  const rooms = list(obj(data?.rooms).rooms).flatMap((room) => {
    const name = ROOM_NAMES[room?.category];
    const asOf = istInstant(room?.as_of);
    const free = whole(room?.available, 20_000);
    if (!name || free === null || room.status !== 'available' || !recent(asOf, now, MAX_AGE.rooms) || istDate(Date.parse(asOf)) !== today) return [];
    return [{ name, free, asOf, relayed: relays(room), source: 'ttdseva' }];
  });

  const quotas = list(obj(data?.quotas).quotas).flatMap((quota) => {
    const name = QUOTA_NAMES[quota?.category];
    const current = obj(quota?.current);
    const forMonth = month(current.quota_month);
    if (!name || !forMonth) return [];
    const next = obj(quota.next_opening);
    const opens = istInstant(next.opens);
    return [{
      name,
      forMonth,
      full: current.status === 'completed',
      openedAt: istInstant(current.opened),
      next: opens && Date.parse(opens) > now && month(next.quota_month) ? { forMonth: next.quota_month, opensAt: opens } : null
    }];
  });

  const done = whole(crowd.darshanCompleted, 300_000);
  const waiting = whole(crowd.inQueueNow, 300_000);
  return {
    at,
    wait: wait && { ...wait, asOf: at, source: 'ttdseva' },
    ttdOnX: relayWait && recent(relayAt, now, MAX_AGE.officialWait) ? { ...relayWait, asOf: relayAt, source: 'ttdseva', relayed: 'TTD on X' } : null,
    tokens,
    rooms,
    quotas,
    crowd: done === null && waiting === null ? null : { done, waiting, asOf: at, source: 'ttdseva' }
  };
}

/* ---------- tirumalainfo.com ---------- */

export function parseTirumalainfo(data, now) {
  const meta = obj(data?.meta);
  const times = obj(data?.meta_field_ts);
  const publishedAt = unixInstant(data?.published_ts);
  if (!publishedAt || !recent(publishedAt, now, DAY)) throw new Error('tirumalainfo.com feed is missing or out of date');
  // Each field has its own edit time. The oldest edit of a pair dates the pair.
  const editedAt = (...keys) => {
    const stamps = keys.map((key) => unixInstant(times[key]));
    return stamps.some((stamp) => !stamp) ? null : stamps.sort()[0];
  };
  const range = (from, to, maxAge) => {
    const value = hours(meta[from], meta[to]);
    const asOf = editedAt(from, to);
    return value && recent(asOf, now, maxAge) ? { ...value, asOf, source: 'tirumalainfo' } : null;
  };
  const count = (key) => {
    const value = whole(meta[key], 300_000);
    const asOf = editedAt(key);
    return value !== null && recent(asOf, now, MAX_AGE.count) && istDate(Date.parse(asOf)) === istDate(now) ? { value, asOf } : null;
  };

  const tokens = {};
  const cycles = obj(obj(data?.ssd)._token_cycles);
  const tokenAt = unixInstant(obj(obj(data?.published_sections).ssd).ts);
  if (recent(tokenAt, now, 12 * HOUR)) {
    for (const [key, cycle] of [['ssd', cycles.ssd], ['divya', cycles.dd]]) {
      const current = obj(obj(cycle).cur);
      if (current.phase === 'suspended' && civilDate(current.darshan_date) >= istDate(now)) {
        tokens[key] = { state: 'stopped', darshanDate: current.darshan_date, left: null, leftAt: null, asOf: tokenAt, source: 'tirumalainfo' };
      }
    }
  }

  const free = count('accom_cro');
  const done = count('darshan_done');
  const waiting = count('waiting_count');
  return {
    at: publishedAt,
    wait: range('wait_from', 'wait_to', MAX_AGE.wait),
    ticketWait: range('eta_300_from', 'eta_300_to', MAX_AGE.wait),
    tokens,
    rooms: free ? [{ name: 'Rooms left to register at the CRO', free: free.value, asOf: free.asOf, relayed: null, source: 'tirumalainfo' }] : [],
    crowd: done || waiting ? {
      done: done?.value ?? null,
      waiting: waiting?.value ?? null,
      asOf: [done?.asOf, waiting?.asOf].filter(Boolean).sort()[0],
      source: 'tirumalainfo'
    } : null
  };
}

/* ---------- Putting it together ---------- */

export function buildLiveStatus({ reports, notices, counter, ttdseva, tirumalainfo }, now) {
  const latest = reports?.[0] ?? null;
  const reportIsCurrent = latest && recent(latest.publishedAt, now, MAX_AGE.officialWait);
  const official = [
    reportIsCurrent && latest.wait ? { ...latest.wait, asOf: latest.publishedAt, source: 'ttd-news', url: latest.url } : null,
    ttdseva?.ttdOnX ?? null
  ].filter(Boolean).sort((a, b) => b.asOf.localeCompare(a.asOf));

  return {
    status: 'ok',
    generatedAt: new Date(now).toISOString(),
    wait: { official: official[0] ?? null, others: [ttdseva?.wait, tirumalainfo?.wait].filter(Boolean) },
    ticketWait: tirumalainfo?.ticketWait ?? null,
    queue: reportIsCurrent && (latest.compartments !== null || latest.outsideLineAt || latest.directLine) ? {
      compartments: latest.compartments, outsideLineAt: latest.outsideLineAt, directLine: latest.directLine,
      asOf: latest.publishedAt, source: 'ttd-news'
    } : null,
    tokens: {
      ssd: ttdseva?.tokens.ssd ?? tirumalainfo?.tokens.ssd ?? null,
      divya: ttdseva?.tokens.divya ?? tirumalainfo?.tokens.divya ?? null,
      // TTD's homepage counter is only useful while its darshan date is today or later.
      counter: counter ? { ...counter, current: counter.darshanDate >= istDate(now) } : null
    },
    rooms: [...(ttdseva?.rooms ?? []), ...(tirumalainfo?.rooms ?? [])],
    crowd: [ttdseva?.crowd, tirumalainfo?.crowd].filter(Boolean),
    daily: latest ? { latest, history: reports.slice(0, 30).map(({ date, pilgrims, wait }) => ({ date, pilgrims, wait })) } : null,
    notices: notices ?? [],
    quotas: ttdseva?.quotas ?? []
  };
}

async function getJson(url, { fetchImpl, timeoutMs, memory, at }) {
  try {
    const data = await fetchJson(url, { fetchImpl, timeoutMs });
    memory.set(url, { at, data });
    return data;
  } catch (error) {
    const kept = memory.get(url);
    if (kept && at - kept.at <= REUSE_MS) return kept.data;
    throw error;
  }
}

async function fetchJson(url, { fetchImpl, timeoutMs }) {
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  if (text.length > 2_000_000) throw new Error('Response exceeded the expected size');
  return JSON.parse(text);
}

const warmMemory = new Map();

export async function collectLiveStatus({ fetchImpl = fetch, now = Date.now, timeoutMs = 12_000, log = console.error, memory = warmMemory } = {}) {
  const at = now();
  const options = { fetchImpl, timeoutMs, memory, at };
  const jobs = {
    reports: ['ttd-news', async () => parseDailyReports(await getJson(DAILY_URL, options))],
    notices: ['ttd-news', async () => parseNotices(await getJson(NOTICES_URL, options), at)],
    counter: ['ttd-home', async () => {
      const { slot, darshanDate, balance, checkedAt } = await fetchTtdSsdStatus({ fetchImpl, timeoutMs, now: () => new Date(at) });
      return { slot, darshanDate, balance, checkedAt };
    }],
    ttdseva: ['ttdseva', async () => parseTtdseva(await getJson(TTDSEVA_URL, options), at)],
    tirumalainfo: ['tirumalainfo', async () => parseTirumalainfo(await getJson(TIRUMALAINFO_URL, options), at)]
  };
  const names = Object.keys(jobs);
  const settled = await Promise.allSettled(names.map((name) => jobs[name][1]()));
  const parts = {};
  const failed = new Set();
  settled.forEach((result, index) => {
    const name = names[index];
    if (result.status === 'fulfilled') { parts[name] = result.value; return; }
    failed.add(jobs[name][0]);
    log(`Live status: ${name} failed`, result.reason?.message || result.reason);
  });
  if (!Object.keys(parts).length) throw new Error('Every live status source failed');
  return {
    ...buildLiveStatus(parts, at),
    sources: Object.entries(SOURCES).map(([id, source]) => ({ id, ...source, ok: !failed.has(id) }))
  };
}

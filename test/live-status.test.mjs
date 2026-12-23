import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_URL, NOTICES_URL, TIRUMALAINFO_URL, TTDSEVA_URL,
  collectLiveStatus, istInstant, parseDailyReport, parseDailyReports, parseNotices, parseTirumalainfo, parseTtdseva
} from '../api/_live-status.mjs';
import handler from '../api/live-status.mjs';
import { hoursLabel, queueLabel, sourceLabel, timeLabel, tokenLabel } from '../live-status-model.js';

const NOW = Date.parse('2026-12-23T19:15:00+05:30');
const quiet = () => {};
const post = (title, date, body = '', link = 'https://news.tirumala.org/a/') => ({ id: 1, date, link, title: { rendered: title }, content: { rendered: body } });
const DAILY = post('Total pilgrims who had darshan on 22.12.2026: 88,961', '2026-12-23T08:33:11', '<p>Total pilgrims who had darshan on 22.12.2026: 88,961</p><p>Tonsures: 27,148</p><p>Hundi kanukalu: 5.93 CR</p><p>Laddu sale&#8230; 4.21 Lac</p><p>Annaprasadam&#8230; 3.72 Lac</p><p>Ashwini hospital &#8230; 4,705</p><p>Present Situation on 22-12-2026:</p><p>Waiting Compartments..Outside line at Silathoranam.</p><p>Approx. Darshan Time for Sarvadarshanam (without SSD Tokens)&#8230;20 H.</p>');
const report = (situation, wait) => parseDailyReport(post(DAILY.title.rendered, DAILY.date, `<p>Waiting Compartments${situation}</p><p>Approx. Darsan Time for Sarvadarshanam (with out SSD Tokens)…${wait}</p>`));

const seva = () => ({
  crowd: { lastUpdated: '2026-12-23 19:14', darshanCompleted: 50895, inQueueNow: 50457, darshanCards: [{ key: 'sarva', wait: '22–24', unit: 'Hours', open: true }] },
  daily: { sarva_wait_today: { hours_min: 20, hours_max: 20, as_of: '2026-12-23 12:02', source: 'TTD on X', link: 'https://evil.example/' } },
  ssd: { as_of: '2026-12-23 19:14', tokens: [
    { category: 'ssd', issued_today: { for_darshan: '2026-12-24', issued_on: '2026-12-23', status: 'cancelled' } },
    { category: 'divya', issued_today: { for_darshan: '2026-12-24', issued_on: '2026-12-23', status: 'issuing', available: 640, available_at: '2026-12-23 19:00' } }
  ] },
  rooms: { rooms: [
    { category: 'offline_a', status: 'available', available: 206, as_of: '2026-12-23 15:11', source: 'TTD on X' },
    { category: 'offline_b', status: 'available', available: 83, as_of: '2026-12-23 07:11', source: 'TTD on X' }
  ] },
  quotas: { quotas: [{ category: 'rs300_sed', name: '<img src=x>', current: { quota_month: '2027-02', opened: '2026-11-24 10:00', status: 'completed' }, next_opening: { quota_month: '2027-03', opens: '2026-12-24 10:00' } }] }
});
const at = (time) => Date.parse(`2026-12-23T${time}:00+05:30`) / 1000;
const info = () => ({
  published_ts: at('19:06'),
  published_sections: { ssd: { ts: at('19:06') } },
  meta: { wait_from: 7, wait_to: 13, eta_300_from: 3, eta_300_to: 6, accom_cro: 45, darshan_done: 41850, waiting_count: 13153 },
  meta_field_ts: { wait_from: at('19:06'), wait_to: at('19:00'), eta_300_from: at('19:06'), eta_300_to: at('19:06'), accom_cro: at('19:01'), darshan_done: at('18:42'), waiting_count: at('19:02') },
  ssd: { _token_cycles: { ssd: { cur: { phase: 'suspended', darshan_date: '2026-12-24' } }, dd: { cur: { phase: 'open', darshan_date: '2026-12-24' } } } }
});
const HOME = '<span id="cph_Home_lblSlotName">1</span><span id="cph_Home_lblSlotDate">16-Dec-2026</span><span id="cph_Home_lblAvailableQuota">0</span>';
function fakeFetch(overrides = {}) {
  return async (url) => {
    const body = url in overrides ? overrides[url] : { [DAILY_URL]: [DAILY], [NOTICES_URL]: [post('GHAT ROAD CLOSED _ తెలుగు', '2026-12-23T10:00:00')], [TTDSEVA_URL]: seva(), [TIRUMALAINFO_URL]: info() }[url] ?? HOME;
    if (body instanceof Error) throw body;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body));
  };
}
const collect = (overrides) => collectLiveStatus({ fetchImpl: fakeFetch(overrides), now: () => NOW, log: quiet, memory: new Map() });

test('the TTD daily report is read in full', () => {
  assert.deepEqual(parseDailyReport(DAILY), {
    date: '2026-12-22', pilgrims: 88961, tonsures: 27148, hundiCrore: 5.93, ladduLakh: 4.21, mealsLakh: 3.72,
    compartments: null, outsideLineAt: 'Silathoranam', directLine: false, wait: { from: 20, to: 20 },
    publishedAt: '2026-12-23T03:03:11.000Z', url: 'https://news.tirumala.org/a/'
  });
});
test('the ways TTD writes the wait and the queue are all understood', () => {
  assert.deepEqual(report('..31', '8 -10 H.').wait, { from: 8, to: 10 });
  assert.deepEqual(report('..31', '12-16H.').wait, { from: 12, to: 16 });
  assert.deepEqual(report('..31', '6 – 8 H').wait, { from: 6, to: 8 });
  assert.deepEqual(report('..07', '08 H.').wait, { from: 8, to: 8 });
  assert.deepEqual(report('..Present Direct Line.', 'After 8 AM …. 4 H.').wait, { from: 4, to: 4 });
  assert.equal(report('..Present Direct Line.', '4 H.').directLine, true);
  assert.equal(report('..07', '4 H.').compartments, 7);
  assert.equal(report('.Out side line at ATGH', '4 H.').outsideLineAt, 'ATGH');
  assert.equal(report('..31', 'soon').wait, null);
});
test('a report whose date cannot be right is dropped, and an empty feed is an error', () => {
  assert.equal(parseDailyReport(post('Total pilgrims who had darshan on 22.11.2026: 88,961', '2026-12-23T08:33:11')), null);
  assert.equal(parseDailyReport(post('Total pilgrims who had darshan on 24.12.2026: 88,961', '2026-12-23T08:33:11')), null);
  assert.throws(() => parseDailyReports([]));
  assert.throws(() => parseDailyReports({ code: 'error' }));
});
test('notices keep plans, English titles and TTD links only', () => {
  const titles = parseNotices([
    post('POURNAMI GARUDA SEVA CANCELLED ON DECEMBER 24 _ తెలుగు', '2026-12-23T18:44:06'),
    DAILY,
    post('SSD TOKENS SUSPENDED', '2026-12-01T10:00:00'),
    post('TTD EO INSPECTS DARSHAN ARRANGEMENTS', '2026-12-23T10:00:00'),
    post('ROOMS CLOSED', '2026-12-23T10:00:00', '', 'https://evil.example/'),
    post('PROCESSION HELD', '2026-12-23T10:00:00')
  ], NOW).map((notice) => notice.title);
  assert.deepEqual(titles, ['POURNAMI GARUDA SEVA CANCELLED ON DECEMBER 24']);
});
test('ttdseva.org: posts it relays from TTD are marked, old rooms and free text are left out', () => {
  const data = parseTtdseva(seva(), NOW);
  assert.deepEqual([data.wait.from, data.wait.to], [22, 24]);
  assert.equal(data.ttdOnX.relayed, 'TTD on X');
  assert.deepEqual(data.rooms.map((room) => room.free), [206]);
  assert.equal(data.tokens.ssd.state, 'stopped');
  assert.equal(data.tokens.divya.left, 640);
  assert.equal(data.quotas[0].full, true);
  assert.doesNotMatch(JSON.stringify(data), /evil|<img/);
  const stale = seva(); stale.crowd.lastUpdated = '2026-12-23 17:00';
  assert.throws(() => parseTtdseva(stale, NOW));
  const yesterday = seva(); yesterday.ssd.tokens[0].issued_today.issued_on = '2026-12-22';
  assert.equal(parseTtdseva(yesterday, NOW).tokens.ssd, undefined);
});
test('tirumalainfo.com: each figure uses its own edit time, not the publish time', () => {
  const data = parseTirumalainfo(info(), NOW);
  assert.equal(data.wait.asOf, istInstant('2026-12-23 19:00'));
  assert.equal(data.crowd.asOf, istInstant('2026-12-23 18:42'));
  assert.equal(data.tokens.ssd.state, 'stopped');
  assert.equal(data.tokens.divya, undefined);
  const old = info(); old.meta_field_ts.wait_from = at('10:00'); old.meta_field_ts.accom_cro = at('10:00');
  assert.equal(parseTirumalainfo(old, NOW).wait, null);
  assert.deepEqual(parseTirumalainfo(old, NOW).rooms, []);
  const zero = info(); zero.meta.wait_from = 0; zero.meta.wait_to = 0;
  assert.equal(parseTirumalainfo(zero, NOW).wait, null);
});
test('TTD leads, partner readings stay separate, and a stale TTD counter is flagged', async () => {
  const data = await collect();
  assert.equal(sourceLabel(data.wait.official), 'TTD on X, via ttdseva.org');
  assert.deepEqual(data.wait.others.map((reading) => [reading.source, reading.from]), [['ttdseva', 22], ['tirumalainfo', 7]]);
  assert.equal(data.tokens.counter.current, false);
  assert.ok(data.sources.every((source) => source.ok));
});
test('any source can fail without taking the others down', async () => {
  const down = new Error('down');
  const noPartners = await collect({ [TTDSEVA_URL]: down, [TIRUMALAINFO_URL]: '<html>' });
  assert.equal(noPartners.wait.official.source, 'ttd-news');
  assert.deepEqual(noPartners.wait.others, []);
  assert.deepEqual(noPartners.sources.filter((source) => !source.ok).map((source) => source.id), ['ttdseva', 'tirumalainfo']);
  const noTtd = await collect({ [DAILY_URL]: down, [NOTICES_URL]: down });
  assert.equal(noTtd.daily, null);
  assert.equal(noTtd.wait.others.length, 2);
  await assert.rejects(collectLiveStatus({ fetchImpl: async () => { throw down; }, now: () => NOW, log: quiet, memory: new Map() }));
});
test('odd shapes from a partner never throw past that partner', async () => {
  for (const body of [null, [], { crowd: null }, { crowd: { lastUpdated: 5 } }]) {
    const data = await collect({ [TTDSEVA_URL]: body, [TIRUMALAINFO_URL]: body });
    assert.equal(data.wait.official.source, 'ttd-news');
  }
});
test('the endpoint accepts GET only', async () => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ method: 'POST' }, res);
  assert.equal(res.code, 405);
});
test('labels read naturally', () => {
  assert.equal(hoursLabel({ from: 20, to: 20 }), '20 hours');
  assert.equal(hoursLabel({ from: 7, to: 13 }), '7–13 hours');
  assert.equal(hoursLabel({ from: 1, to: 1 }), '1 hour');
  assert.equal(timeLabel('2026-12-23T03:03:11Z', NOW), '8:33 AM');
  assert.equal(timeLabel('2026-12-22T03:03:11Z', NOW), '22 Dec, 8:33 AM');
  assert.equal(tokenLabel(null).title, 'Not known right now');
  assert.equal(tokenLabel({ state: 'issuing', left: 0 }).title, '0 left');
  assert.equal(queueLabel({ compartments: 1 }), '1 compartment was full');
});
test('a slow source keeps its last good answer for half an hour, and no longer', async () => {
  const memory = new Map();
  const run = (overrides, now) => collectLiveStatus({ fetchImpl: fakeFetch(overrides), now: () => now, log: quiet, memory });
  await run({}, NOW);
  const down = { [TIRUMALAINFO_URL]: new Error('timeout') };
  const soon = await run(down, NOW + 20 * 60_000);
  assert.equal(soon.wait.others.at(-1).source, 'tirumalainfo');
  assert.equal(soon.wait.others.at(-1).asOf, istInstant('2026-12-23 19:00'));
  const later = await run(down, NOW + 40 * 60_000);
  assert.ok(later.wait.others.every((reading) => reading.source !== 'tirumalainfo'));
});

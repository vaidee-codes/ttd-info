import { number, timeLabel, dayLabel, monthLabel, hoursLabel, sourceLabel, queueLabel, tokenLabel } from './live-status-model.js';

const REFRESH_MS = 2 * 60 * 1000;
const root = document.querySelector('[data-live]');
const strip = document.querySelector('[data-live-strip-text]');
const $ = (name) => document.querySelector(`[data-live-${name}]`);

function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== ''));
  return node;
}
function anchor(href, text) {
  const node = el('a', '', text);
  node.href = href;
  return node;
}
const official = (reading) => reading.source.startsWith('ttd-') || Boolean(reading.relayed);
const stamp = (reading) => el('p', 'live-stamp', `${sourceLabel(reading)} · ${timeLabel(reading.asOf)}`);
const badge = (reading) => el('span', `source-badge ${official(reading) ? 'official' : 'community'}`, official(reading) ? 'TTD figure' : 'Partner site');

function table(headings, rows) {
  const node = el('table', 'live-table');
  node.append(el('thead', '', el('tr', '', ...headings.map((text) => { const th = el('th', '', text); th.scope = 'col'; return th; }))));
  node.append(el('tbody', '', ...rows.map((cells) => el('tr', '', ...cells.map((cell, index) => {
    const td = el(index ? 'td' : 'th', '', cell);
    if (index) td.dataset.label = headings[index]; else td.scope = 'row';
    return td;
  })))));
  return node;
}

function renderWait(data) {
  // Without a current TTD figure, the first partner reading takes the main place, labelled as such.
  const main = data.wait.official || data.wait.others[0];
  const rest = data.wait.others.filter((reading) => reading !== main);
  const box = $('wait');
  box.replaceChildren(el('p', 'live-kicker', 'Sarva Darshan wait without a token'));
  if (main) {
    box.append(el('p', 'live-hours', hoursLabel(main)), badge(main), stamp(main));
    if (data.queue) box.append(el('p', 'live-queue', `${queueLabel(data.queue)} (TTD, ${timeLabel(data.queue.asOf)}).`));
  } else {
    box.append(el('p', 'live-hours is-unknown', 'Not known right now'), el('p', 'live-stamp', 'No source has a recent figure.'));
  }
  const readings = rest.map((reading) => ['Without a token', reading]);
  if (data.ticketWait) readings.push(['With a ₹300 ticket', data.ticketWait]);
  $('others').replaceChildren(readings.length
    ? el('ul', 'live-readings', ...readings.map(([label, reading]) => el('li', '', el('span', 'live-reading-label', label), el('strong', '', hoursLabel(reading)), stamp(reading))))
    : el('p', 'live-stamp', 'No partner site has a recent figure.'));
}

function tokenCard(node, name, token, counter) {
  const { state, title } = tokenLabel(token);
  node.dataset.state = state;
  node.replaceChildren(el('h3', '', name), el('p', 'live-value', title));
  if (token?.darshanDate) node.append(el('p', '', `For darshan on ${dayLabel(token.darshanDate)}`));
  if (token) node.append(stamp({ ...token, asOf: token.leftAt || token.asOf }));
  if (counter) {
    node.append(el('p', 'live-foot', counter.current
      ? `TTD’s website shows ${number.format(counter.balance)} left for ${dayLabel(counter.darshanDate)}.`
      : `TTD’s website still shows ${dayLabel(counter.darshanDate)}, so its balance is not current.`));
  }
}

function roomsCard(node, rooms) {
  node.dataset.state = !rooms.length ? 'unknown' : rooms.some((room) => room.free > 0) ? 'open' : 'stopped';
  node.replaceChildren(el('h3', '', 'Rooms at the CRO counter'));
  if (!rooms.length) {
    node.append(el('p', 'live-value', 'Not known right now'), el('p', 'live-foot', 'Ask at the Central Reception Office in Tirumala.'));
    return;
  }
  node.append(el('ul', 'live-rooms', ...rooms.map((room) => el('li', '', el('span', '', room.name), el('strong', '', number.format(room.free)), stamp(room)))));
}

function renderCrowd(crowd) {
  $('crowd-section').hidden = !crowd.length;
  const count = (value) => (value === null ? '—' : number.format(value));
  $('crowd').replaceChildren(table(['Source', 'Had darshan today', 'Waiting now', 'Time'],
    crowd.map((row) => [sourceLabel(row), count(row.done), count(row.waiting), timeLabel(row.asOf)])));
}

function chart(history) {
  const days = history.slice(0, 14).reverse();
  const top = Math.max(...days.map((day) => day.pilgrims));
  const describe = (day) => `${dayLabel(day.date)}: ${number.format(day.pilgrims)} pilgrims`;
  const readout = el('p', 'live-readout', describe(days.at(-1)));
  const bars = el('div', 'live-bars');
  bars.setAttribute('aria-hidden', 'true');
  for (const day of days) {
    const bar = el('span', 'live-bar-fill');
    bar.style.height = `${(day.pilgrims / top) * 100}%`;
    const column = el('div', 'live-bar-column', el('div', 'live-bar-track', bar), el('span', 'live-bar-day', String(Number(day.date.slice(8)))));
    const pick = () => {
      bars.querySelector('.is-picked')?.classList.remove('is-picked');
      column.classList.add('is-picked');
      readout.textContent = describe(day);
    };
    column.addEventListener('pointerenter', pick);
    column.addEventListener('click', pick);
    if (day === days.at(-1)) column.classList.add('is-picked');
    bars.append(column);
  }
  const details = el('details', 'live-history', el('summary', '', `All ${history.length} days as a table`), table(['Date', 'Pilgrims', 'Wait the next morning'],
    history.map((day) => [dayLabel(day.date), number.format(day.pilgrims), day.wait ? hoursLabel(day.wait) : '—'])));
  return el('div', 'live-chart', el('h3', '', `Pilgrims who had darshan, last ${days.length} reported days`), readout, bars, details);
}

let shownReport = '';
function renderDaily(daily) {
  $('daily-section').hidden = !daily;
  // Redraw only for a new report, so an open table or picked bar survives a refresh.
  if (!daily || shownReport === daily.latest.publishedAt) return;
  shownReport = daily.latest.publishedAt;
  const { latest, history } = daily;
  const facts = [
    ['Had darshan', number.format(latest.pilgrims)],
    ['Hair offered', latest.tonsures === null ? null : number.format(latest.tonsures)],
    ['Hundi offerings', latest.hundiCrore === null ? null : `₹${latest.hundiCrore.toFixed(2)} crore`],
    ['Laddus sold', latest.ladduLakh === null ? null : `${latest.ladduLakh.toFixed(2)} lakh`],
    ['Free meals', latest.mealsLakh === null ? null : `${latest.mealsLakh.toFixed(2)} lakh`]
  ].filter(([, value]) => value !== null);
  const line = el('p', 'live-intro', `For ${dayLabel(latest.date)}, posted ${timeLabel(latest.publishedAt)}. `);
  if (latest.url) line.append(anchor(latest.url, 'Read it on TTD News'));
  $('daily').replaceChildren(line, el('dl', 'live-facts', ...facts.map(([label, value]) => el('div', '', el('dt', '', label), el('dd', '', value)))), ...(history.length > 1 ? [chart(history)] : []));
}

function renderQuotas(quotas) {
  $('quota-section').hidden = !quotas.length;
  $('quotas').replaceChildren(table(['Quota', 'For', 'Status', 'Next opening'], quotas.map((quota) => [
    quota.name, monthLabel(quota.forMonth), quota.full ? 'Full' : 'Not marked full',
    quota.next ? `${timeLabel(quota.next.opensAt)} (${monthLabel(quota.next.forMonth)})` : '—'
  ])));
}

function renderNotices(notices) {
  $('notice-section').hidden = !notices.length;
  $('notices').replaceChildren(...notices.map((notice) => el('li', '', anchor(notice.url, notice.title), el('span', '', timeLabel(notice.publishedAt)))));
}

function render(data) {
  if (strip) {
    const main = data.wait.official || data.wait.others[0];
    if (main) strip.textContent = `Sarva Darshan wait without a token: ${hoursLabel(main)} (${sourceLabel(main)}, ${timeLabel(main.asOf)})`;
  }
  if (!root) return;
  renderWait(data);
  tokenCard($('ssd'), 'SSD tokens', data.tokens.ssd, data.tokens.counter);
  tokenCard($('divya'), 'Divya Darshan tokens', data.tokens.divya, null);
  roomsCard($('rooms'), data.rooms);
  renderCrowd(data.crowd);
  renderDaily(data.daily);
  renderQuotas(data.quotas);
  renderNotices(data.notices);
  root.hidden = false;
}

let last = null;
let loadedAt = 0;
let loading = false;
async function load() {
  if (loading) return;
  loading = true;
  const button = $('refresh');
  if (button) button.disabled = true;
  try {
    const response = await fetch('/api/live-status', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data?.status !== 'ok') throw new Error('Unexpected response');
    render(data);
    last = data;
    if (root) {
      const down = data.sources.filter((source) => !source.ok).map((source) => source.name);
      $('updated').textContent = `Checked at ${timeLabel(data.generatedAt)} IST.${down.length ? ` Not responding: ${down.join(', ')}.` : ''}`;
    }
  } catch {
    if (root) $('updated').textContent = last
      ? `Couldn’t refresh. These figures were checked at ${timeLabel(last.generatedAt)} IST.`
      : 'Couldn’t load the figures. Try again, or open the sources below.';
  } finally {
    loadedAt = Date.now();
    loading = false;
    if (button) button.disabled = false;
  }
}

if (root || strip) load();
if (root) {
  $('refresh').hidden = false;
  $('refresh').addEventListener('click', load);
  setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > REFRESH_MS) load(); });
}

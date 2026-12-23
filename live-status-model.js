// Wording and time rules for the live status page. No DOM, so tests can import it.
const IST = 'Asia/Kolkata';
const dayKey = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST });
const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST });
const longDay = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST });
const longMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: IST });
export const number = new Intl.NumberFormat('en-IN');

export function timeLabel(iso, now = Date.now()) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const time = clock.format(at).toUpperCase();
  return dayKey(at) === dayKey(now) ? time : `${shortDay.format(at)}, ${time}`;
}
const noon = (date) => new Date(`${date}T12:00:00+05:30`);
export const dayLabel = (date) => longDay.format(noon(date));
export const monthLabel = (value) => longMonth.format(noon(`${value}-01`));

export function hoursLabel({ from, to }) {
  return from === to ? `${from} ${from === 1 ? 'hour' : 'hours'}` : `${from}–${to} hours`;
}

const NAMES = { 'ttd-news': 'TTD', 'ttd-home': 'TTD', ttdseva: 'ttdseva.org', tirumalainfo: 'tirumalainfo.com' };
export function sourceLabel({ source, relayed }) {
  const name = NAMES[source] || 'Unknown source';
  return relayed ? `${relayed}, via ${name}` : name;
}

export function queueLabel(queue) {
  if (!queue) return '';
  if (queue.outsideLineAt) return `The queue was outside the compartments, up to ${queue.outsideLineAt}`;
  if (queue.directLine) return 'The line was moving straight in, with no wait in the compartments';
  return `${queue.compartments} ${queue.compartments === 1 ? 'compartment was' : 'compartments were'} full`;
}

export function tokenLabel(token) {
  if (!token) return { state: 'unknown', title: 'Not known right now' };
  if (token.state === 'stopped') return { state: 'stopped', title: 'Not being issued' };
  if (token.state === 'issuing') return { state: 'open', title: token.left === null ? 'Being issued' : `${number.format(token.left)} left` };
  if (token.state === 'finished') return { state: 'stopped', title: 'Finished for today' };
  return { state: 'unknown', title: 'Not started yet today' };
}

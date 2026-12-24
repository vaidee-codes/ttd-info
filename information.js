import { indiaDate, matches, eventStatus, releaseStatus } from './information-filters.mjs';
for (const scope of document.querySelectorAll('[data-filter-scope]')) {
  const controls = scope.querySelector('[data-controls]');
  const search = scope.querySelector('[data-search]');
  const month = scope.querySelector('[data-month]');
  const temple = scope.querySelector('[data-temple]');
  const items = [...scope.querySelectorAll('[data-search-item]')];
  if(month) month.value = indiaDate().slice(0,7);
  function update() {
    let count = 0;
    for(const item of items) {
      item.hidden = !matches({text:item.dataset.searchText,date:item.dataset.date,endDate:item.dataset.endDate,temple:item.dataset.temple}, {query:search?.value,month:month?.value,temple:temple?.value});
      if(!item.hidden) count++;
      const status = item.querySelector('[data-event-status]');
      if(status) status.textContent = eventStatus(item.dataset.date,item.dataset.endDate,indiaDate());
    }
    for(const group of scope.querySelectorAll('[data-date-group], [data-letter-group]')) group.hidden = ![...group.querySelectorAll('[data-search-item]')].some(item=>!item.hidden);
    scope.querySelector('[data-empty]').hidden = count !== 0;
    scope.querySelector('[data-result-count]').textContent = `${count} ${scope.hasAttribute('data-events') ? 'published entries' : 'results'}`;
  }
  function reset() { if(search) search.value=''; if(month) month.value=''; if(temple) temple.value=''; update(); }
  controls.hidden = false;
  controls.addEventListener('input',update);
  controls.addEventListener('change',update);
  scope.querySelector('[data-reset]').addEventListener('click',reset);
  // Alphabet and inbound glossary anchors remain reachable even after filtering.
  function revealHash() {
    let id; try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if(target && scope.contains(target) && target.closest('[data-search-item], [data-letter-group]')) {
      reset(); requestAnimationFrame(()=>target.scrollIntoView());
    }
  }
  scope.querySelector('.alphabet')?.addEventListener('click',reset);
  window.addEventListener('hashchange',revealHash);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) update(); });
  update(); revealHash();
}
const releaseCards = [...document.querySelectorAll('[data-release-start]')];
const releaseList = document.querySelector('[data-release-list]');
const releaseTools = document.querySelector('[data-release-tools]');
const togglePast = document.querySelector('[data-toggle-past]');
const nextPanel = document.querySelector('[data-next-release]');
const isPast = card => card.dataset.state === 'released' || card.dataset.state === 'closed';
let showPast = false;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if(cls) node.className = cls;
  if(text != null) node.textContent = text;
  return node;
}

// The hero card shows the first release that is open now or still to come.
function renderNext() {
  const body = nextPanel?.querySelector('[data-next-body]');
  if(!body) return;
  const pick = releaseCards.find(c => c.dataset.state === 'open') || releaseCards.find(c => c.dataset.state === 'upcoming');
  body.replaceChildren();
  if(!pick) {
    const empty = el('div', 'next-empty');
    empty.append(el('p', 'next-title', 'No upcoming dates yet'), el('p', null, 'Every date published so far has passed. New dates go up here as soon as TTD announces them.'));
    body.append(empty);
    return;
  }
  const [month, weekday] = [...pick.querySelectorAll('.event-date span')].map(s => s.textContent);
  const when = el('div', 'next-when');
  const meta = el('div', 'next-meta');
  meta.append(el('strong', null, `${month} · ${weekday}`), el('span', null, pick.querySelector('.release-time')?.textContent || ''));
  when.append(el('span', 'next-day', pick.querySelector('.event-date strong').textContent), meta);
  const title = el('a', 'next-title next-link', pick.querySelector('h3').textContent);
  title.href = `#${pick.id}`;
  const status = el('span', `release-status status-${pick.dataset.state}`, pick.querySelector('[data-release-status]').textContent);
  body.append(when, title, el('p', 'next-for', pick.querySelector('.eyebrow').textContent), status);
}

function renderReleaseList() {
  if(!releaseList) return;
  const past = releaseCards.filter(isPast).length;
  releaseList.classList.toggle('hide-past', !showPast);
  // Written here, not in the page: crawlers read hidden text and would report that every date has passed.
  const empty = releaseList.querySelector('[data-release-empty]');
  empty.hidden = showPast || past < releaseCards.length;
  if (!empty.hidden && !empty.firstChild) empty.append(el('p', '', 'Every date published so far has passed. New dates go up here as soon as TTD announces them.'));
  releaseTools.hidden = past === 0;
  togglePast.textContent = showPast ? 'Hide past releases' : `Show ${past} past release${past === 1 ? '' : 's'}`;
  togglePast.setAttribute('aria-expanded', String(showPast));
}

function refreshReleases() {
  for(const item of releaseCards) {
    const status = item.querySelector('[data-release-status]');
    status.textContent = releaseStatus(item.dataset.releaseStart, item.dataset.releaseEnd || '');
    item.dataset.state = status.textContent.split(' ')[0].toLowerCase();
  }
  renderReleaseList();
  renderNext();
}
if(releaseCards.length) {
  togglePast?.addEventListener('click', () => { showPast = !showPast; renderReleaseList(); });
  refreshReleases();
  document.addEventListener('visibilitychange', () => { if(!document.hidden) refreshReleases(); });
}

// Guides: mark the article being read in the side contents.
const toc = document.querySelector('[data-reading-toc]');
if(toc && 'IntersectionObserver' in window) {
  const links = new Map([...toc.querySelectorAll('a[href^="#"]')].map(a => [a.getAttribute('href').slice(1), a]));
  const observer = new IntersectionObserver(entries => {
    for(const entry of entries) {
      if(!entry.isIntersecting) continue;
      for(const a of links.values()) a.removeAttribute('aria-current');
      links.get(entry.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  for(const id of links.keys()) { const target = document.getElementById(id); if(target) observer.observe(target); }
}

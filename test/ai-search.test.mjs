import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { outputs } from '../scripts/build-information.mjs';
import { product, bookings, extensionFaq, bookingFaq } from '../content/product.mjs';
import { releases } from '../content/information.mjs';
const read = file => readFileSync(new URL('../'+file, import.meta.url), 'utf8');
const unescape = s => s.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const graph = file => JSON.parse(outputs.get(file).match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];

test('structured data parses and every FAQ answer is also visible on the page',()=>{
 assert.ok(graph('index.html').some(g=>g['@type']==='WebSite'));
 for(const file of ['extension.html','booking-guide.html']){
  const visible=unescape(outputs.get(file).replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ');
  const faq=graph(file).find(g=>g['@type']==='FAQPage');
  assert.ok(faq.mainEntity.length>=extensionFaq.length);
  for(const q of faq.mainEntity) assert.ok(visible.includes(q.name),`${file}: ${q.name} is not visible`);
 }
 for(const [,answer] of [...extensionFaq,...bookingFaq]) assert.ok(unescape(outputs.get('extension.html')+outputs.get('booking-guide.html')).includes(answer));
 for(const b of bookings) assert.ok(unescape(outputs.get('booking-guide.html')).includes(b.answer));
});
test('ratings are quoted with a date in the text, never as our own review markup',()=>{
 for(const [,html] of outputs) assert.doesNotMatch(html,/aggregateRating|"Review"/);
 assert.match(outputs.get('extension.html'),/On \d+ \w+ \d{4}, the Chrome Web Store showed/);
});
test('prices match the support page and the independence notice is everywhere',()=>{
 const support=read('support.html');
 for(const p of product.passes){ assert.ok(support.includes(`₹${p.inr}`)); assert.ok(outputs.get('llms.txt').includes(`₹${p.inr} for ${p.days} days`)); }
 for(const file of ['extension.html','booking-guide.html','llms.txt']) assert.match(outputs.get(file),/not affiliated with or endorsed by/i);
});
test('llms.txt lists every release date and only links to pages in the sitemap',()=>{
 const text=outputs.get('llms.txt');
 for(const r of releases.items) assert.ok(text.includes(r.title));
 for(const m of text.matchAll(/\]\((https:\/\/[^)]+)\)/g)) assert.ok(outputs.get('sitemap.xml').includes(`<loc>${m[1]}</loc>`),m[1]);
});
test('the page does not tell crawlers that every release date has passed',()=>{
 assert.doesNotMatch(outputs.get('index.html'),/Every date published so far has passed/);
});

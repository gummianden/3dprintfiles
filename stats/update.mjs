// Reads the visitor counters and adds the new visits to visits.csv.
// There is one GitHub release for each site, with one-byte files that count.js on the sites fetches. GitHub counts the downloads.
// Runs by itself from .github/workflows/visits.yml.
import fs from 'node:fs'; import path from 'node:path';
const HERE = import.meta.dirname, REPO = process.env.GITHUB_REPOSITORY || 'gummianden/3dprintfiles', API = process.env.API || 'https://api.github.com', UP = process.env.UPLOADS || 'https://uploads.github.com', at = f => path.join(HERE, f);
export const SITES = { landing: 'Landing page', 'long-reach': 'Long Reach', 'fx3-side-grip': 'FX3 Side Grip' };
const names = JSON.parse(fs.readFileSync(at('names.json'), 'utf8')), wait = ms => new Promise(r => setTimeout(r, ms));
const NOTE = 'These tiny files are the visitor counter for the website. Each visit fetches a few of them, and GitHub counts how often each one is fetched. There is nothing here to download. The results are in the stats folder.';
// GitHub limits how many files may be made in an hour, so the first runs make them in portions, the most needed first
const PORTION = +(process.env.PORTION || 220), FIRST = 'DK US DE GB FR NL SE NO IN CA AU PL ES IT BR CN JP CH AT BE FI CZ RU UA PT RO TR MX KR TW'.split(' ');

async function call(url, options = {}) {
  const r = await fetch(url, { ...options, headers: { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', ...options.headers } }); if (!r.ok) throw Object.assign(Error(`${r.status} ${url}`), { status: r.status }); return r.json();
}
const files = site => ['visit', 'page', ...(site === 'landing' ? [] : Object.keys(names.download).map(k => 'download-' + k)), 'country-unknown', ...Object.keys(names.source).map(k => 'source-' + k)];

async function counters() {
  const now = {}, missing = [[], []];
  for (const site of Object.keys(SITES)) {
    const tag = 'visits-' + site; let rel; try { rel = await call(`${API}/repos/${REPO}/releases/tags/${tag}`); } catch (e) { if (e.status !== 404) throw e; rel = await call(`${API}/repos/${REPO}/releases`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tag_name: tag, name: 'Visitor counter: ' + SITES[site], body: NOTE, prerelease: true, make_latest: 'false' }) }); }
    const have = {}; for (let page = 1; ; page++) { const a = await call(`${API}/repos/${REPO}/releases/${rel.id}/assets?per_page=100&page=${page}`); for (const x of a) have[x.name.slice(0, -4)] = x.download_count; if (a.length < 100) break; }
    for (const n in have) now[site + '/' + n] = have[n]; const add = (list, ns) => { for (const n of ns) if (!(n in have)) list.push([site, rel.id, n]); };
    add(missing[0], [...files(site), ...FIRST.map(c => 'country-' + c)]); add(missing[1], Object.keys(names.country).filter(c => c !== 'unknown' && !FIRST.includes(c)).map(c => 'country-' + c));
  }
  const all = missing.flat(); let made = 0;
  for (const [site, id, n] of all.slice(0, PORTION)) { try { await call(`${UP}/repos/${REPO}/releases/${id}/assets?name=${n}.txt`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '.' }); now[site + '/' + n] = 0; made++; } catch (e) { if (![403, 429].includes(e.status)) throw e; console.log('GitHub asks for a pause; the next run continues.'); break; } await wait(+(process.env.PAUSE || 1000)); }
  if (all.length) console.log(`${made} counters made, ${all.length - made} left for the next runs`); return now;
}

const today = new Date(Date.now() - 36e5).toISOString().slice(0, 10), now = await counters(), was = JSON.parse(fs.readFileSync(at('counters.json'), 'utf8')), sum = new Map();
for (const l of fs.readFileSync(at('visits.csv'), 'utf8').trim().split('\n').slice(1)) { const i = l.lastIndexOf(','); sum.set(l.slice(0, i), +l.slice(i + 1)); }
for (const [k, v] of Object.entries(now)) { const d = v - (was[k] || 0); if (d <= 0) continue; const [site, n] = k.split('/'), i = n.indexOf('-'), key = [today, site, i < 0 ? n : n.slice(0, i), i < 0 ? 'all' : n.slice(i + 1)].join(); sum.set(key, (sum.get(key) || 0) + d); }
fs.writeFileSync(at('visits.csv'), ['date,site,type,name,visits', ...[...sum].map(([k, v]) => `${k},${v}`).sort()].join('\n') + '\n');
// a counter that could not be read keeps its last value, so nothing is counted twice
fs.writeFileSync(at('counters.json'), JSON.stringify(Object.fromEntries(Object.entries({ ...was, ...now }).filter(([, v]) => v).sort(([a], [b]) => a < b ? -1 : 1)), null, 0).replace(/,/g, ',\n') + '\n');

const since = n => new Date(Date.now() - 36e5 - (n - 1) * 864e5).toISOString().slice(0, 10), total = (site, from = '') => [...sum].reduce((s, [k, v]) => { const [d, w, t] = k.split(','); return s + (w === site && t === 'visit' && d >= from ? v : 0); }, 0);
fs.writeFileSync(at('README.md'), `# Visits

**[See all the numbers](https://gummianden.github.io/3dprintfiles/stats/)**: visits for each day, countries, where people came from and what they downloaded.

| | Last 7 days | Last 30 days | In all |
| --- | ---: | ---: | ---: |
${Object.entries(SITES).map(([k, n]) => `| ${n} | ${total(k, since(7))} | ${total(k, since(30))} | ${total(k)} |`).join('\n')}

Last changed ${today}. Counted without cookies. One visit is one browser tab. The country comes from the time zone of the visitor's clock, so it is a good guess, not a fact. Visitors who ask not to be tracked are not counted.

To leave out your own visits, open https://gummianden.github.io/3dprintfiles/#ignore-me once in each browser you use.
`);
console.log(sum.size, 'rows');

// Makes src/emoji-index.json, the list behind 小表情 (src/memes.ts), from the public pages of emojirepo.org: names, search words and picture files; the pictures
// themselves stay there. Run by hand when there are new emoji: node scripts/emoji-index.mjs. robots.txt there allows the pages and not /api/, so only pages are
// read, one a second.
import fs from 'node:fs';
const SITE = 'https://emojirepo.org/zh', UA = { headers: { 'User-Agent': 'desktop-pet-widget/1.0 (personal use)' } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(path) {
  await wait(1000);
  const r = await fetch(path.startsWith('http') ? path : SITE + path, UA);
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.text();
}
/** the data a page carries along */
const inside = (html) => [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1])).join('');
const tone = /-1f3f[b-f]/;

// every emoji's name and words
const words = {};
for (const m of inside(await page('')).matchAll(/"([0-9a-f]{4,5}(?:-[0-9a-f]{4,5})*)":(\{"name":"(?:[^"\\]|\\.)*","keywords":\[[^\]]*\]\})/g)) words[m[1]] = JSON.parse(m[2]);
console.log('names', Object.keys(words).length);
// which group each is in, and the order people know
const group = {};
let g = '';
for (const l of (await page('https://unicode.org/Public/emoji/16.0/emoji-test.txt')).split('\n')) {
  if (l.startsWith('# group: ')) g = l.slice(9).trim();
  const m = l.match(/^([0-9A-F ]+?)\s*; fully-qualified/);
  if (m) group[m[1].toLowerCase().split(' ').join('-')] = g;
}
// cards of a collection: [key, file, name, code in the app]
async function cards(path, folder) {
  const out = [];
  for (let p = 1; ; p++) {
    const d = inside(await page(`${path}?page=${p}`)), n = out.length;
    for (const c of d.split('["$","article",').slice(1)) {
      const src = c.match(new RegExp(`image\\.emojirepo\\.org/${folder}/([^"]+)","alt":"((?:[^"\\\\]|\\\\.)*)"`));
      if (src) out.push([JSON.parse(c.match(/^"(?:[^"\\]|\\.)*"/)[0]), src[1], JSON.parse(`"${src[2]}"`), c.match(/"children":"(\[[^"\]]+\])"/)?.[1] ?? '']);
    }
    process.stdout.write(`${path} ${p}: ${out.length}\r`);
    if (out.length === n || !d.includes(`?page=${p + 1}`)) break;
  }
  console.log();
  return out;
}
const red = await cards('/rednote-emojis', 'rednote-emoji'), tik = await cards('/tiktok-emojis', 'tiktok'), three = {};
for (const [key, file] of await cards('/3d-emoji', '3d-emoji')) {
  const code = key.split(':')[0].trim().split(/\s+/).join('-');
  if (/_3d(_default)?\.png$/.test(file) && !tone.test(code)) three[code] ??= file;
}
const bare = (c) => c.replace(/-fe0f/g, ''), three2 = Object.fromEntries(Object.entries(three).map(([c, f]) => [bare(c), f]));
const GROUPS = ['Smileys & Emotion', 'People & Body', 'Animals & Nature', 'Food & Drink', 'Travel & Places', 'Activities', 'Objects', 'Symbols']; // (no flags: user)
const all = [];
for (const [code, k] of Object.entries(group)) {
  const i = GROUPS.indexOf(k), w = words[code] ?? words[bare(code)];
  if (i < 0 || tone.test(code) || !w) continue;
  all.push([code, i, w.name, [...new Set(w.keywords)].filter((x) => x !== w.name).join(' '), (three2[bare(code)] ?? '').replace(/\.png$/, '')]);
}
fs.writeFileSync('src/emoji-index.json', JSON.stringify({ all, red: red.map(([, f, n, c]) => [f, n, c]), tik: tik.map(([, f, n, c]) => [f, n, c]) }));
console.log('emoji', all.length, 'with 3D', all.filter((x) => x[4]).length, '小红书', red.length, 'TikTok', tik.length, Math.round(fs.statSync('src/emoji-index.json').size / 1024) + ' KB');

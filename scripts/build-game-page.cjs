// Fills spiel.html from the game's update log, so both always say the same.
// Run from repos/website after the log changed: node scripts/build-game-page.cjs
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../game/docs/release/update-log.js'), 'utf8');

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const PICTURES = { 6: ['web-mission-1920', 1920, 1080], 7: ['car-touareg', 492, 304], 9: ['packs', 905, 937], 10: ['ny-year', 640, 248] };
let n = 0;
const heads = [];
// Same names as the helpers of the Word template, but they return HTML. bullet/numbered items are grouped below.
const V = {
    C: {}, PW: 9000, HeadingLevel: {},
    run: (t, o = {}) => (o.bold ? `<strong>${esc(t)}</strong>` : esc(t)),
    para: (runs, o = {}) => ('heading' in o ? `<h3>${runs.join('')}</h3>` : runs.join('')),
    kicker: () => '', spacer: () => '',
    h1: (t) => { heads.push(t); n += 1; return `</section>\n<section id="s${n}">\n<h2>${esc(t)}</h2>`; },
    lead: (t) => `<p class="lead">${esc(t.replace('Dieses Dokument zeigt', 'Diese Seite zeigt'))}</p>${picture()}`,
    body: (t) => `<p>${esc(t)}</p>`,
    bullet: (r) => `<li>${[].concat(r).join('')}</li>`,
    numbered: (t) => `<li class="n">${esc(t)}</li>`,
    note: (title, lines) => [`<div class="hint"><strong>${esc(title.replace('OOC · ', ''))}</strong>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`],
    grid: (w, head, rows) => {
        const text = (c) => (c.startsWith('<strong>') ? c.slice(8, -9) : esc(c));
        const pairs = head.length === 4 ? [...rows.map((r) => r.slice(0, 2)), ...rows.map((r) => r.slice(2))].filter((r) => r[0]) : rows;
        return `<dl class="codes">${pairs.map(([a, b, c]) => `<div><dt>${text(a)}</dt><dd>${c ? `<strong>${esc(b)}</strong>${esc(c)}` : esc(b)}</dd></div>`).join('\n')}</dl>`;
    },
};
function picture() {
    if (!PICTURES[n]) return '';
    const [name, w, h] = PICTURES[n];
    return `\n<img class="pic" src="/assets/images/site/${name}.webp" width="${w}" height="${h}" alt="" loading="lazy">`;
}
// shortcut: reads the log's content() by its position in the file, update the two markers if that file is restructured
const code = src.slice(src.indexOf('// h2 der Vorlage'), src.indexOf('async function main'));
if (!code.includes('function content()')) throw new Error('update-log.js looks different now');
const parts = new Function(...Object.keys(V), `${code}\nreturn content();`)(...Object.values(V)).flat();
const flat = parts.filter(Boolean).join('\n')
    .replace(/(?:<li class="n">.*<\/li>\n?)+/g, (m) => `<ol>\n${m.replace(/ class="n"/g, '')}</ol>\n`)
    .replace(/(?<!<ol>\n)(?:^<li>.*<\/li>\n?)+/gm, (m, at, all) => (all.slice(0, at).lastIndexOf('<ol>') > all.slice(0, at).lastIndexOf('</ol>') ? m : `<ul>\n${m}</ul>\n`))
    .replace('</section>\n', '') + '\n</section>';
// Each section: heading and picture side by side, then its topics in two columns
const html = flat.replace(/(<section id="s\d+">\n)(<h2>.*\n<p class="lead">.*<\/p>)(?:\n(<img.*>))?\n([\s\S]*?)(?=\n*<\/section>)/g, (_, open, head, pic, rest) =>
    `${open}<div class="sec-head"><div>${head}</div>${pic ?? ''}</div>\n<div class="cards">\n${rest.split(/\n(?=<h3>)/).map((g) => `<div class="group">\n${g.trim()}\n</div>`).join('\n')}\n</div>`);
if ((html.match(/sec-head/g) ?? []).length !== n || /undefined|\[object/.test(html) || n < 5) throw new Error('unexpected content');
const date = src.match(/\["Stand", "([\d.]+)"\]/)[1];
const toc = `<ul>${heads.map((t, i) => `<li><a href="#s${i + 1}">${esc(t)}</a></li>`).join('')}</ul>`;
const file = path.join(__dirname, '../spiel.html');
const put = (page, name, value) => page.replace(new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`), (_, a, b) => a + value + b);
fs.writeFileSync(file, put(put(put(fs.readFileSync(file, 'utf8'), 'toc', toc), 'log', `\n${html}\n`), 'date', date));
console.log(`spiel.html: ${n} sections, Stand ${date}`);

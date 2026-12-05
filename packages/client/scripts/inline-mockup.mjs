// Turns dist-mockup/ into one self-contained file, dist-mockup/tantrum-mockup.html:
// the script, the styles, the fonts and the logos are all inlined, so it opens anywhere with no server.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '../dist-mockup');
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const read = (rel) => fs.readFileSync(path.join(dir, rel.replace(/^\.?\//, '')));

html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_, src) => `<script type="module">${read(src).toString().replace(/<\/script/g, '<\\/script')}</script>`);
html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, href) => `<style>${read(href)}</style>`);
// Logos and icons referenced from public/: inline as data URLs. The PWA manifest is dropped (no server to install from).
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
html = html.replace(/(src|href)="\.\/((?:brand\/)?[\w.-]+\.(svg|png))"/g, (_, attr, rel, ext) =>
  `${attr}="data:image/${ext === 'svg' ? 'svg+xml' : 'png'};base64,${read(rel).toString('base64')}"`);
const out = path.join(dir, 'tantrum-mockup.html');
fs.writeFileSync(out, html);
console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB)`);

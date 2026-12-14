// Builds the page served at hazylua.dev/violentmonkey-scripts/: one plain HTML
// list of the userscripts at the repo root, read from their headers, each with an
// Install button that opens its raw .user.js URL. Opening that URL with Violentmonkey (or
// another userscript manager) installed shows its install page.
//
// Writes dist/violentmonkey-scripts/index.html. dist/ mirrors the domain's root,
// so any static server can serve it. Run from the repo root: node scripts/build-site.mjs

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { listUserscripts, readHeader, RAW_BASE } from './userscripts.mjs';

const SOURCE_BASE = 'https://github.com/hazylua/violentmonkey-scripts/blob/main/';
const OUT_DIR = 'dist/violentmonkey-scripts';

const escape = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const items = listUserscripts().map(file => {
    const meta = readHeader(file);
    if (!meta) throw new Error(`${file}: no ==UserScript== header`);
    const name = meta.name?.[0] || file;
    const sites = [...(meta.match || []), ...(meta.include || [])];
    return `    <li>
      <h2>${escape(name)}</h2>
      <p>${escape(meta.description?.[0] || '')}</p>
      <p>Version ${escape(meta.version?.[0] || '?')}. Runs on: ${sites.map(s => `<code>${escape(s)}</code>`).join(', ')}</p>
      <p><button type="button" data-url="${escape(RAW_BASE + file)}" onclick="location.href = this.dataset.url">Install</button> <a href="${escape(SOURCE_BASE + file)}">Source</a></p>
    </li>`;
});

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>violentmonkey-scripts</title>
</head>
<body>
  <h1>violentmonkey-scripts</h1>
  <p>Userscripts for <a href="https://violentmonkey.github.io/">Violentmonkey</a>. With Violentmonkey installed, press Install to open its install page. Installed scripts update themselves from the <a href="https://github.com/hazylua/violentmonkey-scripts">repository</a>'s main branch.</p>
  <ul>
${items.join('\n')}
  </ul>
</body>
</html>
`;

rmSync('dist', { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/index.html`, html);
console.log(`wrote ${OUT_DIR}/index.html with ${items.length} script(s)`);

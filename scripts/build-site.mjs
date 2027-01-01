
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { DEFAULT_LOCALE, loadLocales } from './messages.mjs';
import { ICON, listUserscripts, readHeader, RAW_BASE } from './userscripts.mjs';

const SOURCE_BASE = 'https://github.com/hazylua/violentmonkey-scripts/blob/main/';
const OUT_DIR = 'dist/violentmonkey-scripts';

const escape = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const messages = loadLocales()[DEFAULT_LOCALE];

function msg(key, htmlValues = {}) {
    if (!messages[key]) throw new Error(`locales/${DEFAULT_LOCALE}.json: missing ${key}`);
    return escape(messages[key]).replace(/\{\{(\w+)\}\}/g, (_, name) => htmlValues[name]);
}

const intro = msg('installPage.intro')
    .replace(escape('<link>'), '<a href="https://violentmonkey.github.io/">')
    .replace(escape('</link>'), '</a>');

const items = listUserscripts().map(file => {
    const meta = readHeader(file);
    if (!meta) throw new Error(`${file}: no ==UserScript== header`);
    const name = meta.name?.[0] || file;
    const sites = [...(meta.match || []), ...(meta.include || [])];
    const details = msg('installPage.details', {
        version: escape(meta.version?.[0] || '?'),
        sites: sites.map(s => `<code>${escape(s)}</code>`).join(', '),
    });
    return `    <li>
      <h2>${escape(name)}</h2>
      <p>${escape(meta.description?.[0] || '')}</p>
      <p>${details}</p>
      <p><button type="button" data-url="${escape(RAW_BASE + file)}" onclick="location.href = this.dataset.url">${msg('installPage.install')}</button> <a href="${escape(SOURCE_BASE + file)}">${msg('installPage.source')}</a></p>
    </li>`;
});

const html = `<!DOCTYPE html>
<html lang="${DEFAULT_LOCALE}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${msg('installPage.title')}</title>
  <link rel="icon" type="image/svg+xml" href="${ICON}">
</head>
<body>
  <h1>${msg('installPage.title')}</h1>
  <p>${intro}</p>
  <ul>
${items.join('\n')}
  </ul>
</body>
</html>
`;

rmSync('dist', { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/index.html`, html);
copyFileSync(ICON, `${OUT_DIR}/${ICON}`);
console.log(`wrote ${OUT_DIR}/index.html with ${items.length} script(s)`);

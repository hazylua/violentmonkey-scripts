import { readFileSync, writeFileSync } from 'node:fs';
import { bucketOf, loadLocales, writeMessages } from './messages.mjs';
import { listUserscripts } from './userscripts.mjs';

const locales = loadLocales();

for (const file of listUserscripts()) {
    const source = readFileSync(file, 'utf8');
    const output = writeMessages(source, bucketOf(file), locales);
    if (output === source) continue;
    writeFileSync(file, output);
    console.log(`wrote messages into ${file}`);
}

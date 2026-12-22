import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { bucketOf, flatten, keyProblems, writeMessages } from './messages.mjs';

const SCRIPT = `// ==UserScript==
// @name         Demo
// @description  Old
// ==/UserScript==

(() => {
    'use strict';

    show(msg('demo.found', { count: found }));
})();
`;

const LOCALES = {
    en: flatten({ demo: { description: 'Demo $& script', found_one: '{{count}} match', found_other: '{{count}} matches' } }),
};

function run(source, languages, found) {
    let shown;
    vm.runInNewContext(source, { navigator: { languages }, found, show: text => { shown = text; } });
    return shown;
}

test('names a bucket after the script file', () => {
    assert.equal(bucketOf('ytmusic-youtube-link.user.js'), 'ytmusicYoutubeLink');
});

test('writes the description and a script that shows its messages', () => {
    const output = writeMessages(SCRIPT, 'demo', LOCALES);
    assert.match(output, /^\/\/ @description {2}Demo \$& script$/m);
    assert.equal(run(output, ['en-US'], 0), '0 matches');
    assert.equal(run(output, ['en-US'], 1), '1 match');
    assert.equal(run(output, [], 2), '2 matches');
});

test('writing twice changes nothing', () => {
    const output = writeMessages(SCRIPT, 'demo', LOCALES);
    assert.equal(writeMessages(output, 'demo', LOCALES), output);
});

test('replaces the old text when a message changes', () => {
    const output = writeMessages(SCRIPT, 'demo', LOCALES);
    const changed = { en: { ...LOCALES.en, 'demo.found_other': '{{count}} hits' } };
    assert.equal(run(writeMessages(output, 'demo', changed), ['en'], 2), '2 hits');
});

test('uses the browser language and falls back to English for a missing message', () => {
    const translated = { ...LOCALES, pt: { 'demo.description': 'Roteiro', 'demo.found_other': '{{count}} resultados' } };
    const output = writeMessages(SCRIPT, 'demo', translated);
    assert.match(output, /^\/\/ @description:pt {2}Roteiro$/m);
    assert.equal(run(output, ['pt-BR', 'en'], 2), '2 resultados');

    const partial = { ...LOCALES, pt: { 'demo.other': 'x' } };
    assert.equal(run(writeMessages(SCRIPT, 'demo', partial), ['pt-BR'], 1), '1 match');
});

test('reports missing, unused and unknown keys', () => {
    const locales = {
        en: { 'demo.description': 'Demo', 'demo.old': 'Old' },
        pt: { 'demo.typo': 'x' },
    };
    assert.deepEqual(keyProblems(SCRIPT, 'demo', locales), [
        'locales/en.json: missing demo.found',
        "locales/en.json: demo.old isn't used",
        "locales/pt.json: demo.typo isn't in en.json",
    ]);
});

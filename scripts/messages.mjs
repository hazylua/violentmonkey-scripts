import { readdirSync, readFileSync } from 'node:fs';

const LOCALES_DIR = new URL('../locales/', import.meta.url);
const MSG_FUNCTION = readFileSync(new URL('msg.js', import.meta.url), 'utf8');

export const DEFAULT_LOCALE = 'en';

const INDENT = '    ';
const BLOCK_RE = /^    const MESSAGES = \{\n[\s\S]*?^    function msg\([\s\S]*?^    \}\n/m;
const BLOCK_START_RE = /^    'use strict';\n\n/m;
const DESCRIPTION_RE = /^\/\/ @description(?::\S+)?\s.*\n/gm;
const PLURAL_SUFFIX_RE = /_(?:zero|one|two|few|many|other)$/;

export function flatten(messages, prefix = '') {
    return Object.fromEntries(Object.entries(messages).flatMap(([name, value]) =>
        typeof value === 'string' ? [[prefix + name, value]] : Object.entries(flatten(value, `${prefix}${name}.`))
    ));
}

export function loadLocales() {
    return Object.fromEntries(readdirSync(LOCALES_DIR).filter(f => f.endsWith('.json')).sort().map(f => [
        f.replace(/\.json$/, ''),
        flatten(JSON.parse(readFileSync(new URL(f, LOCALES_DIR), 'utf8'))),
    ]));
}

export function bucketOf(file) {
    return file.replace(/\.user\.js$/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase());
}

function indent(text) {
    return text.replace(/^(?=.)/gm, INDENT);
}

export function writeMessages(source, bucket, locales) {
    const descriptionKey = `${bucket}.description`;

    const descriptions = Object.entries(locales)
        .filter(([, messages]) => messages[descriptionKey])
        .map(([locale, messages]) => {
            const tag = locale === DEFAULT_LOCALE ? '@description' : `@description:${locale}`;
            return `// ${tag}  ${messages[descriptionKey]}\n`;
        })
        .join('');
    let isFirst = true;
    let output = source.replace(DESCRIPTION_RE, () => {
        const lines = isFirst ? descriptions : '';
        isFirst = false;
        return lines;
    });

    const embedded = Object.fromEntries(Object.entries(locales).map(([locale, messages]) => [
        locale,
        Object.fromEntries(Object.entries(messages).filter(([key]) =>
            key.startsWith(`${bucket}.`) && key !== descriptionKey
        )),
    ]).filter(([, messages]) => Object.keys(messages).length));

    const block = Object.keys(embedded).length
        ? indent(`const MESSAGES = ${JSON.stringify(embedded, null, 4)};\n\n${MSG_FUNCTION}`)
        : '';
    if (BLOCK_RE.test(output)) output = output.replace(BLOCK_RE, () => block);
    else if (block) output = output.replace(BLOCK_START_RE, start => `${start}${block}\n`);
    return output;
}

export function keyProblems(source, bucket, locales) {
    const code = source.replace(BLOCK_RE, '');
    const used = new Set([...code.matchAll(/\bmsg\(\s*'([^']+)'/g)].map(m => m[1]));
    const problems = [];

    const keysOf = messages => new Set(Object.keys(messages)
        .filter(key => key.startsWith(`${bucket}.`))
        .map(key => key.replace(PLURAL_SUFFIX_RE, '')));
    const defined = keysOf(locales[DEFAULT_LOCALE]);

    if (!defined.delete(`${bucket}.description`)) {
        problems.push(`locales/${DEFAULT_LOCALE}.json: missing ${bucket}.description`);
    }
    for (const key of used) {
        if (!defined.has(key)) problems.push(`locales/${DEFAULT_LOCALE}.json: missing ${key}`);
    }
    for (const key of defined) {
        if (!used.has(key)) problems.push(`locales/${DEFAULT_LOCALE}.json: ${key} isn't used`);
    }
    for (const [locale, messages] of Object.entries(locales)) {
        for (const key of keysOf(messages)) {
            if (!defined.has(key) && key !== `${bucket}.description`) {
                problems.push(`locales/${locale}.json: ${key} isn't in ${DEFAULT_LOCALE}.json`);
            }
        }
    }
    return problems;
}

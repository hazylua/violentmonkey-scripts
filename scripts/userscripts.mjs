// Reads the userscripts at the repo root (*.user.js) and their ==UserScript== headers.
// Shared by the header check and the site build, so both see the same scripts.

import { readdirSync, readFileSync } from 'node:fs';

// Violentmonkey and the raw URLs in the headers both point here; scripts self-update from main.
export const RAW_BASE = 'https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/';

// File names of every userscript at `dir`, sorted. Only the .user.js suffix makes
// Violentmonkey open its install page when the file's URL is opened.
export function listUserscripts(dir = '.') {
    return readdirSync(dir).filter(f => f.endsWith('.user.js')).sort();
}

// Returns { key: [values] } from the header, or null when the file has none.
export function parseHeader(source) {
    const m = source.match(/^\/\/ ==UserScript==\r?\n([\s\S]*?)^\/\/ ==\/UserScript==/m);
    if (!m) return null;
    const meta = {};
    for (const line of m[1].split(/\r?\n/)) {
        const kv = line.match(/^\/\/\s*@(\S+)(?:\s+(.*))?$/);
        if (kv) (meta[kv[1]] ||= []).push((kv[2] || '').trim());
    }
    return meta;
}

export function readHeader(file) {
    return parseHeader(readFileSync(file, 'utf8'));
}

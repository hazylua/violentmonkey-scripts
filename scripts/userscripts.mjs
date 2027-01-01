
import { readdirSync, readFileSync } from 'node:fs';

export const RAW_BASE = 'https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/';
export const ICON = 'icon.svg';
export const ICON_URL = RAW_BASE + ICON;

export function listUserscripts(dir = '.') {
    return readdirSync(dir).filter(f => f.endsWith('.user.js')).sort();
}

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

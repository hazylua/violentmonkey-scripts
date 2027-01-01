// ==UserScript==
// @name         PoE Trade Mercenary Skill Scanner
// @namespace    poe-trade-skill-scanner
// @version      1.1.5
// @description  Find mercenaries on the Path of Exile 1 trade site by their skills and supports.
// @icon         https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/icon.svg
// @match        https://www.pathofexile.com/trade/*
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/merc-finder.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/merc-finder.user.js
// ==/UserScript==

(() => {
    'use strict';

    const MESSAGES = {
        "en": {
            "mercFinder.scan.start": "Start scan",
            "mercFinder.scan.stop": "Stop scan",
            "mercFinder.scan.ready": "Ready",
            "mercFinder.scan.starting": "Scanning…",
            "mercFinder.scan.progress_one": "Scanning… {{count}} match",
            "mercFinder.scan.progress_other": "Scanning… {{count}} matches",
            "mercFinder.scan.stopped": "Stopped",
            "mercFinder.scan.finished_one": "Finished: {{count}} match",
            "mercFinder.scan.finished_other": "Finished: {{count}} matches",
            "mercFinder.scan.noTargets": "Can't scan: no search targets.",
            "mercFinder.config.title": "Config",
            "mercFinder.config.targets": "Search targets",
            "mercFinder.config.empty": "No targets",
            "mercFinder.config.requires": "Requires: {{supports}}",
            "mercFinder.config.anySupports": "Any supports",
            "mercFinder.config.remove": "Remove",
            "mercFinder.config.help": "The scan finds results that have every skill listed here, with all its supports at any tier.",
            "mercFinder.config.skill": "Skill",
            "mercFinder.config.skillExample": "Ice Shot",
            "mercFinder.config.supports": "Supports (optional)",
            "mercFinder.config.supportsExample": "Pierce, Faster Attacks",
            "mercFinder.config.add": "Add target",
            "mercFinder.results.title": "Results ({{count}})",
            "mercFinder.results.empty": "No matches",
            "mercFinder.results.noSupports": "No supports",
            "mercFinder.results.skillWithoutSupports": "{{skill}}: No supports",
            "mercFinder.results.gone": "No longer on the page. Scan again.",
            "mercFinder.results.noPrice": "Price unavailable",
            "mercFinder.results.noSeller": "Unknown seller",
            "mercFinder.close": "Close"
        }
    };

    function msg(key, values = {}) {
        const preferred = navigator.languages.flatMap(tag => [tag, tag.split('-')[0]]).find(tag => MESSAGES[tag]);
        for (const locale of [preferred ?? 'en', 'en']) {
            const plural = `${key}_${new Intl.PluralRules(locale).select(values.count)}`;
            const message = MESSAGES[locale][plural] ?? MESSAGES[locale][`${key}_other`] ?? MESSAGES[locale][key];
            if (message) return message.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
        }
        return key;
    }

    const STORAGE_KEY = 'poeTradeMercScannerConfigV1';
    const STYLE_ID = 'poe-merc-scanner-style';
    const UI_ID = 'poe-merc-scanner-ui';

    const DEFAULT_CONFIG = [
    ];

    let targets = loadConfig();

    let scanning = false;
    let scanToken = 0;

    let results = [];
    let resultKeys = new Set();

    let audioCtx = null;


    function loadConfig() {
        try {
            const value = JSON.parse(
                localStorage.getItem(STORAGE_KEY)
            );

            return Array.isArray(value)
                ? value
                : DEFAULT_CONFIG.slice();

        } catch {
            return DEFAULT_CONFIG.slice();
        }
    }

    function saveConfig() {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(targets)
        );
    }


    function norm(value) {
        return String(value ?? '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function getRows() {
        return [
            ...document.querySelectorAll('.resultset > .row')
        ];
    }

    function getRowId(row) {
        return row?.dataset?.id || null;
    }

    function getSkillMods(row) {
        return [
            ...row.querySelectorAll('.item-mod--mercenary')
        ]
            .map(mod => {

                const blocks = [
                    ...mod.children
                ].filter(el => el.tagName === 'DIV');

                const skillBlock = blocks[0];

                const skill =
                    skillBlock
                        ?.querySelector('span')
                        ?.textContent
                        ?.trim() || '';

                const supports = blocks
                    .slice(1)
                    .map(el =>
                        el.textContent
                            .replace(/\s+/g, ' ')
                            .trim()
                    );

                return {
                    skill,
                    supports,
                    element: mod
                };
            })
            .filter(x => x.skill);
    }


    function cleanSupportName(value) {
        return norm(value)
            .replace(/\s*\(\s*tier:\s*\d+\s*\)\s*$/i, '')
            .trim();
    }

    function findMatch(row) {

        const mods = getSkillMods(row);

        const matches = [];

        for (const target of targets) {

            const wantedSkill = norm(target.skill);

            if (!wantedSkill)
                continue;

            const wantedSupports = (target.supports || [])
                .map(cleanSupportName)
                .filter(Boolean);

            let foundMod = null;

            for (const mod of mods) {

                if (norm(mod.skill) !== wantedSkill)
                    continue;

                const actualSupports = new Set(
                    mod.supports.map(cleanSupportName)
                );

                const missing = wantedSupports.filter(
                    support => !actualSupports.has(support)
                );

                if (missing.length === 0) {
                    foundMod = mod;
                    break;
                }
            }

            if (!foundMod)
                return null;

            matches.push({
                target,
                skill: foundMod.skill,
                supports: foundMod.supports
                    .map(cleanSupportName)
            });
        }

        return matches.length
            ? matches
            : null;
    }


    function priceText(row) {
        return row
            .querySelector('.price')
            ?.innerText
            ?.replace(/\s+/g, ' ')
            .trim()
            || msg('mercFinder.results.noPrice');
    }

    function sellerText(row) {
        return row
            .querySelector('.profile-link a')
            ?.textContent
            ?.trim()
            || msg('mercFinder.results.noSeller');
    }


    function highlight(row) {
        row.classList.add('poe-merc-scan-hit');

        row.scrollIntoView({
            block: 'center',
            behavior: 'smooth'
        });
    }

    function addResult(row, match) {
        const id = getRowId(row);

        if (!id || resultKeys.has(id))
            return;

        resultKeys.add(id);

        results.push({
            id,

            skill: match
                .map(m => m.skill)
                .join(' + '),

            supports: match.map(m =>
                m.supports.length
                    ? `${m.skill}: ${m.supports.join(', ')}`
                    : msg('mercFinder.results.skillWithoutSupports', { skill: m.skill })
            ),

            target: match.map(m => m.target),

            price: priceText(row),

            seller: sellerText(row)
        });

        highlight(row);

        updateResultsButton();
    }

    function updateResultsButton() {
        const button = document.querySelector(
            '#poe-merc-results-button'
        );

        if (button) {
            button.textContent =
                msg('mercFinder.results.title', { count: results.length });
        }
    }

    function rowStillExists(id) {
        return document.querySelector(
            `.resultset > .row[data-id="${CSS.escape(id)}"]`
        );
    }

    function scrollToResult(result, item) {

        const row = rowStillExists(result.id);

        if (!row) {
            showResultGone(item);

            return;
        }

        highlight(row);

        closeModal('results');
    }


    function showResultGone(item) {

        if (item.querySelector('.gone'))
            return;

        const gone =
            document.createElement('div');

        gone.className =
            'gone';

        gone.setAttribute(
            'role',
            'alert'
        );

        gone.textContent =
            msg('mercFinder.results.gone');

        item.appendChild(gone);
    }


    function sleep(ms) {
        return new Promise(resolve =>
            setTimeout(resolve, ms)
        );
    }


    async function waitForMoreRows(
        previousCount,
        previousHeight,
        token
    ) {

        const started = performance.now();

        const TIMEOUT = 8000;
        const POLL = 250;

        while (
            scanning &&
            token === scanToken &&
            performance.now() - started < TIMEOUT
        ) {

            await sleep(POLL);

            const count = getRows().length;

            const height =
                document.documentElement.scrollHeight;

            if (
                count > previousCount ||
                height > previousHeight + 50
            ) {
                return true;
            }
        }

        return false;
    }


    async function scan(token) {

        if (!targets.length) {

            setStatus(
                msg('mercFinder.scan.noTargets')
            );

            scanning = false;

            updateScanButton();

            return;
        }

        setStatus(msg('mercFinder.scan.starting'));

        let safety = 0;

        while (
            scanning &&
            token === scanToken &&
            safety++ < 100000
        ) {

            const rowsBefore = getRows();

            for (const row of rowsBefore) {

                if (
                    !scanning ||
                    token !== scanToken
                ) {
                    break;
                }

                if (
                    row.classList.contains(
                        'poe-merc-scan-processed'
                    )
                ) {
                    continue;
                }

                row.classList.add(
                    'poe-merc-scan-processed'
                );

                const match = findMatch(row);

                if (match) {
                    addResult(row, match);
                }
            }


            if (!scanning || token !== scanToken)
                break;


            const beforeCount =
                getRows().length;

            const beforeHeight =
                document.documentElement.scrollHeight;

            const bottomY = Math.max(
                0,
                document.documentElement.scrollHeight -
                window.innerHeight
            );

            window.scrollTo({
                top: bottomY,
                behavior: 'smooth'
            });

            setStatus(
                msg('mercFinder.scan.progress', { count: results.length })
            );


            await sleep(700);


            const loaded =
                await waitForMoreRows(
                    beforeCount,
                    beforeHeight,
                    token
                );


            if (
                !scanning ||
                token !== scanToken
            ) {
                break;
            }


            if (!loaded) {

                const atBottom =
                    window.scrollY +
                    window.innerHeight >=
                    document.documentElement.scrollHeight - 8;

                if (atBottom) {
                    break;
                }
            }


            const nowRows = getRows();

            for (const row of nowRows) {

                if (
                    row.classList.contains(
                        'poe-merc-scan-processed'
                    )
                ) {
                    continue;
                }

                row.classList.add(
                    'poe-merc-scan-processed'
                );

                const match = findMatch(row);

                if (match) {
                    addResult(row, match);
                }
            }
        }


        if (token === scanToken) {
            finishScan();
        }
    }


    function startScan() {

        if (scanning) {
            stopScan();
            return;
        }


        closeModal('results');

        results = [];

        resultKeys = new Set();


        document
            .querySelectorAll(
                '.poe-merc-scan-hit, ' +
                '.poe-merc-scan-processed'
            )
            .forEach(el => {

                el.classList.remove(
                    'poe-merc-scan-hit',
                    'poe-merc-scan-processed'
                );
            });


        scanning = true;

        scanToken++;

        updateScanButton();

        updateResultsButton();

        scan(scanToken);
    }


    function stopScan() {

        scanning = false;

        scanToken++;

        setStatus(msg('mercFinder.scan.stopped'));

        updateScanButton();
    }


    function finishScan() {

        scanning = false;

        setStatus(
            msg('mercFinder.scan.finished', { count: results.length })
        );

        updateScanButton();

        playFinishedJingle();
    }


    function setStatus(text) {

        const el = document.querySelector(
            '#poe-merc-scan-status'
        );

        if (el) {
            el.textContent = text;
        }
    }


    function updateScanButton() {

        const button = document.querySelector(
            '#poe-merc-scan-button'
        );

        if (!button)
            return;

        button.textContent =
            scanning
                ? msg('mercFinder.scan.stop')
                : msg('mercFinder.scan.start');

        button.classList.toggle(
            'running',
            scanning
        );
    }


    function playFinishedJingle() {

        try {

            audioCtx ||= new (
                window.AudioContext ||
                window.webkitAudioContext
            )();

            const now =
                audioCtx.currentTime;

            const notes = [
                523.25,
                659.25,
                783.99,
                1046.5
            ];

            notes.forEach((frequency, i) => {

                const oscillator =
                    audioCtx.createOscillator();

                const gain =
                    audioCtx.createGain();

                oscillator.type = 'sine';

                oscillator.frequency.value =
                    frequency;

                const start =
                    now + i * 0.11;

                gain.gain.setValueAtTime(
                    0.0001,
                    start
                );

                gain.gain.exponentialRampToValueAtTime(
                    0.12,
                    start + 0.015
                );

                gain.gain.exponentialRampToValueAtTime(
                    0.0001,
                    start + 0.22
                );

                oscillator
                    .connect(gain)
                    .connect(audioCtx.destination);

                oscillator.start(start);

                oscillator.stop(start + 0.24);
            });

        } catch (e) {

            console.warn(
                '[PoE scanner] Could not play jingle:',
                e
            );
        }
    }


    function ensureStyle() {

        if (document.getElementById(STYLE_ID))
            return;

        const style =
            document.createElement('style');

        style.id = STYLE_ID;

        style.textContent = `

            #${UI_ID} {
                position: fixed;
                right: 18px;
                bottom: 18px;
                z-index: 2147483647;

                display: flex;
                flex-direction: column;
                gap: 6px;

                font-family: Arial, sans-serif;
            }


            #${UI_ID} button {
                border: 1px solid #777;

                background: #202020;
                color: #eee;

                padding: 8px 12px;

                border-radius: 4px;

                cursor: pointer;

                box-shadow:
                    0 2px 8px #0008;

                font-size: 13px;
            }


            #${UI_ID} button:hover {
                background: #333;
            }


            #poe-merc-modal button {
                border: 1px solid #777;

                background: #202020;
                color: #eee;

                padding: 8px 12px;

                border-radius: 4px;

                cursor: pointer;

                font-size: 13px;
            }


            #poe-merc-modal button:hover {
                background: #333;
            }


            #${UI_ID} button.running {
                background: #6b2525;
            }


            #poe-merc-scan-status {
                max-width: 260px;

                color: #ccc;

                font-size: 12px;

                text-align: right;

                text-shadow:
                    1px 1px 2px #000;
            }


            /*
                Highlight found listings.
            */

            .poe-merc-scan-hit {

                outline:
                    3px solid #f0c040 !important;

                outline-offset:
                    -3px !important;

                box-shadow:
                    0 0 18px #f0c04099 !important;
            }


            /*
                Modal
            */

            #poe-merc-modal-backdrop {

                position: fixed;

                inset: 0;

                z-index: 2147483646;

                background: #0009;

                display: flex;

                align-items: center;

                justify-content: center;

                font-family: Arial, sans-serif;
            }


            #poe-merc-modal {

                width:
                    min(760px, calc(100vw - 40px));

                max-height:
                    min(760px, calc(100vh - 40px));

                overflow: auto;

                background: #151515;

                color: #ddd;

                border:
                    1px solid #555;

                border-radius: 6px;

                box-shadow:
                    0 12px 40px #000;

                padding: 18px;
            }


            #poe-merc-modal h2 {

                margin:
                    0 0 14px;

                font-size: 18px;
            }


            #poe-merc-modal h3 {

                margin:
                    18px 0 8px;

                font-size: 14px;
            }


            /*
                Config target
            */

            .poe-merc-target {

                border:
                    1px solid #444;

                padding: 10px;

                margin-bottom: 8px;

                border-radius: 4px;

                background: #1d1d1d;
            }


            .poe-merc-target-title {

                font-weight: bold;

                color: #fff;
            }


            .poe-merc-target-supports {

                color: #aaa;

                margin-top: 4px;

                font-size: 12px;
            }


            /*
                Config form
            */

            .poe-merc-form {

                display: grid;

                grid-template-columns:
                    1fr 1fr auto;

                gap: 8px;

                align-items: end;

                font-size: 12px;
            }


            .poe-merc-form input {

                box-sizing: border-box;

                width: 100%;

                background: #0e0e0e;

                color: #eee;

                border:
                    1px solid #555;

                padding: 8px;

                border-radius: 3px;
            }


            .poe-merc-actions {

                display: flex;

                justify-content: flex-end;

                gap: 8px;

                margin-top: 14px;
            }


            /*
                Results
            */

            .poe-merc-result {

                border:
                    1px solid #444;

                padding: 10px;

                margin-bottom: 8px;

                border-radius: 4px;

                background: #1d1d1d;

                cursor: pointer;
            }


            .poe-merc-result:hover {
                background: #292929;
            }


            .poe-merc-result .skill {

                color: #f0d080;

                font-weight: bold;
            }


            .poe-merc-result .supports {

                color: #aaa;

                margin-top: 3px;
            }


            .poe-merc-result .meta {

                color: #888;

                font-size: 12px;

                margin-top: 6px;
            }


            .poe-merc-result .gone {

                color: #f0a090;

                font-size: 12px;

                margin-top: 6px;
            }


            .poe-merc-empty {

                color: #888;

                padding: 20px 0;

                text-align: center;
            }
        `;

        document.head.appendChild(style);
    }


    function createUI() {

        if (document.getElementById(UI_ID))
            return;

        ensureStyle();

        const ui =
            document.createElement('div');

        ui.id = UI_ID;

        ui.innerHTML = `

            <div id="poe-merc-scan-status" role="status">
                ${msg('mercFinder.scan.ready')}
            </div>

            <button id="poe-merc-scan-button">
                ${msg('mercFinder.scan.start')}
            </button>

            <button id="poe-merc-config-button">
                ${msg('mercFinder.config.title')}
            </button>

            <button id="poe-merc-results-button">
                ${msg('mercFinder.results.title', { count: 0 })}
            </button>
        `;

        document.body.appendChild(ui);


        document
            .querySelector('#poe-merc-scan-button')
            .addEventListener(
                'click',
                startScan
            );


        document
            .querySelector('#poe-merc-config-button')
            .addEventListener(
                'click',
                openConfig
            );


        document
            .querySelector('#poe-merc-results-button')
            .addEventListener(
                'click',
                openResults
            );
    }


    function closeModal(kind) {

        const modal =
            document.querySelector(
                `#poe-merc-modal-backdrop[data-kind="${kind}"]`
            );

        modal?.remove();
    }


    function createModal(kind, title) {

        document
            .querySelectorAll(
                '#poe-merc-modal-backdrop'
            )
            .forEach(el => el.remove());


        const backdrop =
            document.createElement('div');

        backdrop.id =
            'poe-merc-modal-backdrop';

        backdrop.dataset.kind =
            kind;

        backdrop.innerHTML = `

            <div id="poe-merc-modal">

                <h2>${title}</h2>

                <div id="poe-merc-modal-content">
                </div>

            </div>
        `;


        backdrop.addEventListener(
            'click',
            event => {

                if (
                    event.target === backdrop
                ) {
                    backdrop.remove();
                }
            }
        );


        document.body.appendChild(backdrop);


        return backdrop.querySelector(
            '#poe-merc-modal-content'
        );
    }


    function openConfig() {

        const content =
            createModal(
                'config',
                msg('mercFinder.config.title')
            );


        const list =
            document.createElement('div');

        list.innerHTML =
            `<h3>${msg('mercFinder.config.targets')}</h3>`;


        function renderTargets() {

            list
                .querySelectorAll(
                    '.poe-merc-target'
                )
                .forEach(
                    el => el.remove()
                );


            if (!targets.length) {

                const empty =
                    document.createElement('div');

                empty.className =
                    'poe-merc-empty poe-merc-target';

                empty.textContent =
                    msg('mercFinder.config.empty');

                list.appendChild(empty);

                return;
            }


            targets.forEach(
                (target, index) => {

                    const item =
                        document.createElement('div');

                    item.className =
                        'poe-merc-target';


                    item.innerHTML = `

                        <div class="poe-merc-target-title">
                        </div>

                        <div class="poe-merc-target-supports">
                        </div>
                    `;


                    item
                        .querySelector(
                            '.poe-merc-target-title'
                        )
                        .textContent =
                        target.skill;


                    item
                        .querySelector(
                            '.poe-merc-target-supports'
                        )
                        .textContent =
                        target.supports?.length

                            ? msg('mercFinder.config.requires', {
                                supports: target.supports.join(', ')
                            })

                            : msg('mercFinder.config.anySupports');


                    const remove =
                        document.createElement('button');

                    remove.textContent =
                        msg('mercFinder.config.remove');

                    remove.style.marginTop =
                        '7px';


                    remove.addEventListener(
                        'click',
                        () => {

                            targets.splice(
                                index,
                                1
                            );

                            saveConfig();

                            renderTargets();
                        }
                    );


                    item.appendChild(remove);

                    list.appendChild(item);
                }
            );
        }


        content.appendChild(list);


        const help =
            document.createElement('p');

        help.style.color =
            '#999';

        help.style.fontSize =
            '12px';

        help.textContent =
            msg('mercFinder.config.help');

        content.appendChild(help);


        const form =
            document.createElement('div');

        form.className =
            'poe-merc-form';


        form.innerHTML = `

            <label>
                ${msg('mercFinder.config.skill')}
                <input
                    id="poe-merc-skill-input"
                    placeholder="${msg('mercFinder.config.skillExample')}"
                >
            </label>

            <label>
                ${msg('mercFinder.config.supports')}
                <input
                    id="poe-merc-support-input"
                    placeholder="${msg('mercFinder.config.supportsExample')}"
                >
            </label>

            <button id="poe-merc-add-target">
                ${msg('mercFinder.config.add')}
            </button>
        `;


        content.appendChild(form);


        form
            .querySelector(
                '#poe-merc-add-target'
            )
            .addEventListener(
                'click',
                () => {

                    const skill =
                        form
                            .querySelector(
                                '#poe-merc-skill-input'
                            )
                            .value
                            .trim();


                    const supports =
                        form
                            .querySelector(
                                '#poe-merc-support-input'
                            )
                            .value
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean);


                    if (!skill)
                        return;


                    targets.push({
                        skill,
                        supports
                    });


                    saveConfig();


                    if (!scanning && targets.length === 1) {
                        setStatus(msg('mercFinder.scan.ready'));
                    }


                    form
                        .querySelector(
                            '#poe-merc-skill-input'
                        )
                        .value = '';


                    form
                        .querySelector(
                            '#poe-merc-support-input'
                        )
                        .value = '';


                    renderTargets();
                }
            );


        const actions =
            document.createElement('div');

        actions.className =
            'poe-merc-actions';


        const close =
            document.createElement('button');

        close.textContent =
            msg('mercFinder.close');


        close.addEventListener(
            'click',
            () => closeModal('config')
        );


        actions.appendChild(close);

        content.appendChild(actions);


        renderTargets();
    }


    function openResults() {

        const content =
            createModal(
                'results',
                msg('mercFinder.results.title', { count: results.length })
            );


        if (!results.length) {

            const empty =
                document.createElement('div');

            empty.className =
                'poe-merc-empty';

            empty.textContent =
                msg('mercFinder.results.empty');

            content.appendChild(empty);

            return;
        }


        results.forEach(
            (result, index) => {

                const item =
                    document.createElement('div');

                item.className =
                    'poe-merc-result';


                const skill =
                    document.createElement('div');

                skill.className =
                    'skill';

                skill.textContent =
                    `${index + 1}. ${result.skill}`;


                const supports =
                    document.createElement('div');

                supports.className =
                    'supports';

                supports.textContent =
                    result.supports.length

                        ? result.supports.join(' • ')

                        : msg('mercFinder.results.noSupports');


                const meta =
                    document.createElement('div');

                meta.className =
                    'meta';

                meta.textContent =
                    `${result.price} — ${result.seller}`;


                item.append(
                    skill,
                    supports,
                    meta
                );


                item.addEventListener(
                    'click',
                    () => scrollToResult(result, item)
                );


                content.appendChild(item);
            }
        );


        const actions =
            document.createElement('div');

        actions.className =
            'poe-merc-actions';


        const close =
            document.createElement('button');

        close.textContent =
            msg('mercFinder.close');


        close.addEventListener(
            'click',
            () => closeModal('results')
        );


        actions.appendChild(close);

        content.appendChild(actions);
    }


    function init() {

        if (!document.body) {

            setTimeout(
                init,
                100
            );

            return;
        }

        createUI();
    }


    init();

})();

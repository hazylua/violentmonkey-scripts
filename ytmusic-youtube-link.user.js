// ==UserScript==
// @name         YouTube Music: Open on YouTube
// @namespace    ytmusic-youtube-link
// @version      1.0.5
// @description  Add an "Open on YouTube" button to the YouTube Music player bar and song menus.
// @icon         https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/icon.svg
// @match        https://music.youtube.com/*
// @grant        none
// @inject-into  auto
// @noframes
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/ytmusic-youtube-link.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/ytmusic-youtube-link.user.js
// ==/UserScript==

(() => {
    'use strict';

    const MESSAGES = {
        "en": {
            "ytmusicYoutubeLink.open": "Open on YouTube"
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

    // YouTube Music enforces Trusted Types, so assigning HTML strings throws; build every element with createElement:
    // https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API

    const LABEL = msg('ytmusicYoutubeLink.open');
    const BUTTON_ID = 'ytml-player-button';
    const MENU_ITEM_CLASS = 'ytml-menu-item';
    const STYLE_ID = 'ytml-style';
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const VIDEO_ID_RE = /^[\w-]{11}$/;

    const BUTTON_PARENTS = [
        'ytmusic-player-bar .middle-controls-buttons',
        'ytmusic-player-bar .right-controls-buttons',
        'ytmusic-player-bar .right-controls',
    ];

    const observedPopups = new WeakSet();

    let menuSource = null;


    function isVideoId(value) {
        return typeof value === 'string' && VIDEO_ID_RE.test(value);
    }

    function youtubeUrl(videoId) {
        return `https://www.youtube.com/watch?v=${videoId}`;
    }

    function pageObject(el) {
        return el.wrappedJSObject || el;
    }

    function rendererData(el) {
        try {
            const obj = pageObject(el);
            return obj.data || obj.__data?.data || null;
        } catch {
            return null;
        }
    }

    function playingVideoId() {
        const player = document.getElementById('movie_player');
        if (player) {
            try {
                const id = pageObject(player).getVideoData?.()?.video_id;
                if (isVideoId(id)) return id;
            } catch {
            }
        }
        if (location.pathname === '/watch') {
            const id = new URLSearchParams(location.search).get('v');
            if (isVideoId(id)) return id;
        }
        return null;
    }

    function endpointVideoId(obj) {
        const radio = obj.watchEndpoint;
        const candidates = [
            obj.addToPlaylistEndpoint?.videoId,
            obj.queueAddEndpoint?.queueTarget?.videoId,
            obj.likeEndpoint?.target?.videoId,
            radio && radio.playlistId === `RDAMVM${radio.videoId}` ? radio.videoId : null,
        ];
        return candidates.find(isVideoId) || null;
    }

    function findVideoId(value, seen = new Set(), depth = 0) {
        if (!value || typeof value !== 'object' || seen.has(value) || depth > 10) return null;
        seen.add(value);
        const id = endpointVideoId(value);
        if (id) return id;
        for (const key of Object.keys(value)) {
            const found = findVideoId(value[key], seen, depth + 1);
            if (found) return found;
        }
        return null;
    }

    function menuVideoId(popup) {
        const elements = [popup, ...popup.querySelectorAll(`#items > :not(.${MENU_ITEM_CLASS})`)];
        for (const el of elements) {
            try {
                const id = findVideoId(rendererData(el));
                if (id) return id;
            } catch {
            }
        }

        for (const a of popup.querySelectorAll('a[href*="watch?"]')) {
            let url;
            try {
                url = new URL(a.getAttribute('href'), location.href);
            } catch {
                continue;
            }
            const v = url.searchParams.get('v');
            if (isVideoId(v) && url.searchParams.get('list') === `RDAMVM${v}`) return v;
        }

        if (menuSource?.isConnected && menuSource.closest?.('ytmusic-player-bar')) {
            return playingVideoId();
        }
        return null;
    }


    function addStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${BUTTON_ID} {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                flex: none;
                width: 40px;
                height: 40px;
                margin: 0 4px;
                border-radius: 50%;
                color: var(--ytmusic-text-secondary, rgba(255, 255, 255, 0.7));
                outline: none;
            }
            #${BUTTON_ID}:hover,
            #${BUTTON_ID}:focus-visible {
                color: var(--ytmusic-text-primary, #fff);
                background: rgba(255, 255, 255, 0.1);
            }
            .${MENU_ITEM_CLASS} {
                display: flex;
                align-items: center;
                gap: 16px;
                height: 48px;
                padding: 0 16px;
                color: var(--ytmusic-text-primary, #fff);
                font-size: 14px;
                line-height: 20px;
                text-decoration: none;
                white-space: nowrap;
                outline: none;
            }
            .${MENU_ITEM_CLASS}:hover,
            .${MENU_ITEM_CLASS}:focus {
                background: rgba(255, 255, 255, 0.1);
            }
            #${BUTTON_ID} svg,
            .${MENU_ITEM_CLASS} svg {
                flex: none;
                width: 24px;
                height: 24px;
                fill: currentColor;
            }
        `;
        (document.head || document.documentElement).append(style);
    }

    function createIcon() {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('fill-rule', 'evenodd');
        path.setAttribute('d', 'M6 5h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4zm4 3.5v7l6-3.5z');
        svg.append(path);
        return svg;
    }

    function createLink() {
        const a = document.createElement('a');
        a.target = '_blank';
        a.rel = 'noopener';
        a.append(createIcon());
        for (const type of ['click', 'auxclick', 'contextmenu']) {
            a.addEventListener(type, e => e.stopPropagation());
        }
        return a;
    }

    function setVideo(link, videoId) {
        const href = videoId ? youtubeUrl(videoId) : null;
        if (link.getAttribute('href') === href) return;
        if (href) link.setAttribute('href', href);
        else link.removeAttribute('href');
    }

    function ensurePlayerButton() {
        if (document.getElementById(BUTTON_ID)) return;

        let parent = null;
        for (const selector of BUTTON_PARENTS) {
            parent = document.querySelector(selector);
            if (parent) break;
        }
        if (!parent) return;

        const button = createLink();
        button.id = BUTTON_ID;
        button.title = LABEL;
        button.setAttribute('aria-label', LABEL);
        const refresh = () => setVideo(button, playingVideoId());
        for (const type of ['pointerenter', 'focus', 'mousedown', 'keydown']) {
            button.addEventListener(type, refresh);
        }
        refresh();

        parent.insertBefore(button, parent.querySelector(':scope > ytmusic-menu-renderer'));
    }

    function createMenuItem() {
        const item = createLink();
        item.className = MENU_ITEM_CLASS;
        item.setAttribute('role', 'menuitem');
        const text = document.createElement('span');
        text.textContent = LABEL;
        item.append(text);
        item.addEventListener('click', () => setTimeout(() => closeMenu(item)));
        return item;
    }

    function closeMenu(item) {
        const dropdown = item.closest('tp-yt-iron-dropdown');
        if (dropdown) {
            try {
                const obj = pageObject(dropdown);
                if (typeof obj.close === 'function') {
                    obj.close();
                    return;
                }
            } catch {
            }
        }
        document.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            bubbles: true,
        }));
    }


    function updateMenu(popup) {
        if (!popup.isConnected) return;
        const videoId = menuVideoId(popup);
        let item = popup.querySelector(`.${MENU_ITEM_CLASS}`);

        if (!videoId) {
            item?.remove();
            return;
        }

        const list = popup.querySelector('#items') || popup;
        if (!item) item = createMenuItem();
        if (item.parentNode !== list) list.append(item);
        setVideo(item, videoId);
    }

    function onNextFrame(fn) {
        let queued = false;
        return () => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                fn();
            });
        };
    }

    function watchPopups() {
        for (const popup of document.querySelectorAll('ytmusic-menu-popup-renderer')) {
            if (observedPopups.has(popup)) continue;
            observedPopups.add(popup);
            const update = onNextFrame(() => updateMenu(popup));
            new MutationObserver(update).observe(popup.closest('tp-yt-iron-dropdown') || popup, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['style', 'hidden', 'aria-hidden', 'href'],
            });
            update();
        }
    }


    function start() {
        addStyle();

        const remember = e => {
            const target = e.target;
            const opensMenu =
                (e.type === 'contextmenu' || target.closest?.('ytmusic-menu-renderer')) &&
                !target.closest?.(`#${BUTTON_ID}, .${MENU_ITEM_CLASS}`);
            menuSource = opensMenu ? target : null;
        };
        document.addEventListener('click', remember, true);
        document.addEventListener('contextmenu', remember, true);

        const update = onNextFrame(() => {
            ensurePlayerButton();
            watchPopups();
        });
        new MutationObserver(update).observe(document.body, { childList: true, subtree: true });
        update();
    }

    start();
})();

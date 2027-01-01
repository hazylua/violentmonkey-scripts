// ==UserScript==
// @name         Dustloop Move Image Zoom
// @namespace    dustloop-move-image-zoom
// @version      1.0.1
// @description  See a move's images at full size without leaving its Dustloop character page.
// @icon         https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/icon.svg
// @match        https://*.dustloop.com/w/*
// @grant        none
// @noframes
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/dustloop-move-image-zoom.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/dustloop-move-image-zoom.user.js
// ==/UserScript==

(() => {
    'use strict';

    const MESSAGES = {
        "en": {
            "dustloopMoveImageZoom.close": "Close",
            "dustloopMoveImageZoom.loadFailed": "The full-size image didn't load."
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

    const MOVE_IMAGE_LINK = '.attack-gallery-image a.mw-file-description';
    const DIALOG_ID = 'dustloop-move-image-zoom';

    const css = `
        #${DIALOG_ID} {
            box-sizing: border-box;
            width: 100vw;
            height: 100vh;
            height: 100dvh;
            max-width: none;
            max-height: none;
            margin: 0;
            padding: 16px;
            border: 0;
            background: rgb(0 0 0 / 0.94);
            color: #fff;
            cursor: zoom-out;
        }
        #${DIALOG_ID}[open] {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        #${DIALOG_ID} img {
            flex: 1;
            width: 100%;
            min-height: 0;
            object-fit: contain;
        }
        #${DIALOG_ID} p {
            margin: 0;
            font-size: 16px;
            line-height: 1.5;
            text-align: center;
            white-space: pre-line;
        }
        #${DIALOG_ID} p:empty {
            display: none;
        }
        #${DIALOG_ID} button {
            position: absolute;
            top: 12px;
            right: 12px;
            width: 44px;
            height: 44px;
            padding: 0;
            border: 0;
            border-radius: 50%;
            background: rgb(0 0 0 / 0.6);
            color: inherit;
            font-size: 28px;
            line-height: 1;
            cursor: pointer;
        }
        #${DIALOG_ID} button:hover {
            background: rgb(70 70 70 / 0.9);
        }
        #${DIALOG_ID} button:focus-visible {
            outline: 2px solid #fff;
        }
        html:has(#${DIALOG_ID}[open]) {
            overflow: hidden;
            scrollbar-gutter: stable;
        }
    `;

    function originalUrl(thumbnailUrl) {
        return thumbnailUrl.replace(/\/thumb(\/.+)\/[^/]+$/, '$1');
    }

    function fileName(link) {
        return decodeURIComponent(link.pathname).replace(/^.*\/File:/, '').replaceAll('_', ' ');
    }

    function captionOf(link) {
        const caption = link.closest('figure')?.nextElementSibling;
        return caption?.matches('.thumbcaption') ? caption.innerText.trim() : '';
    }

    function createDialog() {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);

        const dialog = document.createElement('dialog');
        dialog.id = DIALOG_ID;
        const image = document.createElement('img');
        const caption = document.createElement('p');
        const error = document.createElement('p');
        error.setAttribute('role', 'alert');
        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', msg('dustloopMoveImageZoom.close'));
        dialog.append(image, caption, error, close);
        dialog.addEventListener('click', () => dialog.close());
        document.body.append(dialog);
        return { dialog, image, caption, error, original: null };
    }

    let viewer = null;

    async function zoom(link, thumbnail) {
        viewer ??= createDialog();
        const { dialog, image, caption, error } = viewer;
        const original = new Image();
        original.src = originalUrl(thumbnail.src);
        viewer.original = original;

        caption.textContent = captionOf(link);
        error.textContent = '';
        image.alt = caption.textContent || fileName(link);
        image.src = thumbnail.currentSrc || thumbnail.src;
        dialog.setAttribute('aria-label', image.alt);
        dialog.showModal();

        try {
            await original.decode();
            if (viewer.original === original) image.src = original.src;
        } catch {
            if (viewer.original === original) error.textContent = msg('dustloopMoveImageZoom.loadFailed');
        }
    }

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest(MOVE_IMAGE_LINK);
        const thumbnail = link?.querySelector('img');
        if (!thumbnail) return;
        event.preventDefault();
        zoom(link, thumbnail);
    });
})();

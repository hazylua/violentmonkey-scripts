// ==UserScript==
// @name         PoE2 Patch Notes Without Comments
// @namespace    poe2-patch-notes-no-comments
// @version      1.1.2
// @description  Hide the comments, reply form and "Show comments" link on Path of Exile 2 patch notes posts, leaving only the notes, and the comment count under patch notes in forum lists.
// @match        https://pathofexile2.com/community/*
// @grant        none
// @run-at       document-start
// @noframes
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/poe2-patch-notes-no-comments.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/poe2-patch-notes-no-comments.user.js
// ==/UserScript==

(() => {
    'use strict';

    const css = `
        .post:has(.patch-notes) #comments,
        .post:has(.patch-notes) .post__form,
        .patch-notes__menu-button[href="#comments"],
        .feed-item:has(.tag[href="/community/patch-notes"]) .interaction-controls__comment-count {
            display: none !important;
        }
    `;

    const style = document.createElement('style');
    style.id = 'poe2-patch-notes-no-comments';
    style.textContent = css;
    const insert = () => {
        const parent = document.head || document.documentElement;
        if (!parent) return false;
        parent.appendChild(style);
        return true;
    };
    if (!insert()) {
        const observer = new MutationObserver(() => insert() && observer.disconnect());
        observer.observe(document, { childList: true });
    }
})();

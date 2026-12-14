// ==UserScript==
// @name         PoE2 Patch Notes Without Comments
// @namespace    poe2-patch-notes-no-comments
// @version      1.1.1
// @description  Hide the comments, reply form and "Show comments" link on Path of Exile 2 patch notes posts, leaving only the notes, and the comment count under patch notes in forum lists.
// @match        https://pathofexile2.com/community/*
// @grant        none
// @run-at       document-start
// @noframes
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/poe2-patch-notes-no-comments.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/poe2-patch-notes-no-comments.user.js
// ==/UserScript==

/*
 * The forum is a single-page app: going from the patch notes list to a post
 * doesn't load a new page, so the script matches all of /community/ and does
 * its work with one stylesheet. The rules only apply to a .post that contains
 * .patch-notes, so ordinary forum threads keep their comments. In forum lists
 * (both the Default and Compact displays), the "N comments" button is hidden
 * only on items tagged Patch Notes. Adding the style at document-start means
 * the comments never flash in before hiding.
 *
 * Hiding #comments also hides its loading indicator, so the infinite scroll
 * that loads more comments never sees it and stops fetching.
 */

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
    // At document-start even <html> may not exist yet, so wait for it.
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

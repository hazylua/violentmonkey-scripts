// ==UserScript==
// @name         YouTube Keep Position
// @namespace    youtube-keep-position
// @version      1.0.0
// @description  Stay where you paused when YouTube reloads a video that sat idle.
// @match        https://www.youtube.com/*
// @grant        none
// @inject-into  auto
// @run-at       document-start
// @noframes
// @downloadURL  https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/youtube-keep-position.user.js
// @updateURL    https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/youtube-keep-position.user.js
// ==/UserScript==

(() => {
    'use strict';

    const TOLERANCE_S = 1;
    const MAX_SEEKS = 3;
    const WATCH_AFTER_RESTORE_MS = 5000;
    const COVER_MAX_MS = 15000;
    const SEEK_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'j', 'l', ',', '.', ...'0123456789']);
    const SEEK_CONTROLS = '.ytp-progress-bar-container, .ytp-chapter-container, a[href*="&t="]';

    let position = null;
    let reset = null;
    let frame = null;

    function playerOf(video) {
        return video.closest('#movie_player');
    }

    function currentVideoId(player) {
        try {
            const id = (player.wrappedJSObject ?? player).getVideoData?.()?.video_id;
            if (id) return id;
        } catch {
        }
        return new URLSearchParams(location.search).get('v');
    }

    function isShowingAd(player) {
        return player.classList.contains('ad-showing');
    }

    function isLive(video, player) {
        return !Number.isFinite(video.duration) || Boolean(player.querySelector('.ytp-time-display.ytp-live'));
    }

    function rememberPosition(video, player) {
        if (isShowingAd(player) || video.readyState === 0) return;
        if (video.ended || isLive(video, player)) {
            position = null;
            return;
        }
        position = { videoId: currentVideoId(player), time: video.currentTime };
    }

    function removeFrame() {
        frame?.remove();
        frame = null;
    }

    function captureFrame(video, player) {
        removeFrame();
        if (isShowingAd(player) || video.readyState < 2 || !video.clientWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(video.clientWidth * devicePixelRatio);
        canvas.height = Math.round(video.clientHeight * devicePixelRatio);
        canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height);
        frame = canvas;
    }

    function coverVideo(video) {
        if (!frame) return;
        const { left, top, width, height } = video.style;
        Object.assign(frame.style, { position: 'absolute', zIndex: 1, pointerEvents: 'none', left, top, width, height });
        video.after(frame);
    }

    function uncoverLater() {
        const shown = frame;
        setTimeout(() => shown?.remove(), COVER_MAX_MS);
    }

    function startReset(video) {
        if (reset || !position) return;
        reset = { ...position, seeks: 0, restoredAt: null };
        coverVideo(video);
    }

    function stopReset() {
        reset = null;
        removeFrame();
    }

    function forgetPosition() {
        stopReset();
        position = null;
    }

    function restorePosition(video, player) {
        if (isShowingAd(player)) {
            removeFrame();
            return;
        }
        if (video.readyState === 0) return;
        if (currentVideoId(player) !== reset.videoId) {
            forgetPosition();
            return;
        }
        if (video.currentTime < reset.time - TOLERANCE_S) {
            if (reset.seeks === MAX_SEEKS) {
                stopReset();
                return;
            }
            if (video.seeking && reset.seeks) return;
            reset.seeks += 1;
            video.currentTime = reset.time;
            return;
        }
        if (video.seeking || video.readyState < 2) return;
        removeFrame();
        reset.restoredAt ??= performance.now();
        if (performance.now() - reset.restoredAt > WATCH_AFTER_RESTORE_MS) stopReset();
    }

    function onMediaEvent(event) {
        const video = event.target;
        const player = video instanceof HTMLVideoElement && playerOf(video);
        if (!player) return;

        if (event.type === 'emptied' || event.type === 'loadstart') {
            startReset(video);
            if (video.src.startsWith('blob:')) uncoverLater();
            return;
        }
        if (reset) restorePosition(video, player);
        if (reset) return;
        rememberPosition(video, player);
        if (video.paused && (event.type === 'pause' || event.type === 'seeked')) captureFrame(video, player);
        else if (!video.paused) removeFrame();
    }

    function onUserSeek(event) {
        if (!event.isTrusted) return;
        const seeks = event.type === 'keydown'
            ? SEEK_KEYS.has(event.key) && !event.target.closest?.('input, textarea, [contenteditable]')
            : event.target.closest?.(SEEK_CONTROLS);
        if (seeks) forgetPosition();
    }

    for (const type of ['emptied', 'loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'playing', 'timeupdate', 'pause', 'seeked', 'ended']) {
        document.addEventListener(type, onMediaEvent, true);
    }
    document.addEventListener('keydown', onUserSeek, true);
    document.addEventListener('pointerdown', onUserSeek, true);
    document.addEventListener('yt-navigate-start', forgetPosition);
    window.addEventListener('resize', removeFrame);
})();

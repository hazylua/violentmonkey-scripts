# violentmonkey-scripts

Userscripts for [Violentmonkey](https://violentmonkey.github.io/). Each `.user.js` file at the root is one script.

## Installing

[hazylua.dev/violentmonkey-scripts](https://hazylua.dev/violentmonkey-scripts/) lists every script with an Install button. Opening a script's raw URL, such as `https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/<name>.user.js`, does the same. Each script's `@downloadURL` and `@updateURL` point at that raw URL, so Violentmonkey updates installed copies when `@version` goes up on main.

## Scripts

### b4k Archive Full Thread

- **Thread pages**: when the archive shows a "thread truncated" notice or splits a thread into pages, every page is fetched and the replies are put back into one page, in order. On b4k, `/board/thread/123/` answers "Threads this large can't be opened reliably" and links to `/board/chunk/123/`, whose pages are `/board/chunk/123/500/N/`. "Quoted By" backlinks are rebuilt across pages, links to posts in the thread scroll to them instead of reloading, and the post in the URL hash (`#12345`) is scrolled to once everything is in.
- **Post pages** (`/board/post/123/`): when the archive answers with the truncation notice, the script goes to the thread with `#123` so the thread page can find the post.
- **Quote previews**, search results included: when the quoted post isn't on the page and the archive's post API can't return it, the post is found by searching the thread's pages, and the rest of that thread is then fetched in the background so opening it is fast.
- Fetched pages are cached in IndexedDB for 15 minutes (`CACHE_TTL_MS`). To log what the script detects, run `localStorage.b4kFullThreadDebug = '1'` in the console and reload.

### Dustloop Move Image Zoom

On [Dustloop](https://www.dustloop.com/) character pages, such as [Raven's](https://www.dustloop.com/w/GGXRD-R2/Raven), clicking a move's image or hitbox shows the original file over the page, as large as the window allows, with its caption. Click anywhere or press Esc to close it. Ctrl+click and middle click still open the image's page.

### PoE Trade Mercenary Skill Scanner

Scans Path of Exile trade results for mercenaries carrying the skills you set in its panel. A target is a skill and its supports, such as Ice Shot with Return, Elemental Damage with Attacks, Pierce and Chain. A row matches when every target's skill is on it with all of that target's supports. Support tiers don't matter: "Return" matches "Return (Tier: 3)".

### PoE2 Patch Notes Without Comments

Hides comments only on posts that hold patch notes, so other forum threads keep theirs. In forum lists, Default and Compact, the "N comments" button is hidden only on items tagged Patch Notes. The style goes in at document start, so comments never flash in before hiding.

### YouTube Music: Open on YouTube

- **Player bar**: a button next to the like buttons links to the playing track at `www.youtube.com/watch?v=<id>`. It's a plain link, so middle click and "Copy link address" work too.
- **Song menus**: the menu from a right click on a song or its ⋮ button gets an "Open on YouTube" item at its end. Album, playlist and artist menus are left alone.
- A song with no music video links to the auto-generated "Provided to YouTube" upload of the track.

### YouTube Keep Position

YouTube's links to a video's data expire after some hours. When the player asks for more and gets refused, it drops the video, goes black, loads it again and can start several seconds back. This script puts the video back where you paused it.

- While the player reloads, the frame you paused on stays over it instead of the black screen.
- Videos that ended, live streams and ads are left alone. If you seek during the reload, your seek wins.
- It can't stop the reload itself, so pressing play after a long break may still take a moment.

## Working on the scripts

- Interface text is in `locales/en.json`, grouped by script (`merc-finder.user.js` reads `mercFinder.*`), with the install page under `installPage`. Code refers to it by key: `msg('mercFinder.scan.start')`. After an edit, run `node scripts/write-messages.mjs` and bump the script's `@version`.
- An installed script is a single file, so that command copies each script's messages into its `MESSAGES` object and its `@description`. Don't edit those two by hand. `@name` stays in the script, because Violentmonkey identifies an installed script by it.
- A translation is another file in `locales/`, such as `locales/pt-BR.json`. Scripts use the browser's language and fall back to English for each missing message.
- `node scripts/check-userscripts.mjs` checks headers, syntax, and that every message is used, defined and copied into its script. With `--base <ref>` it also checks that every changed script bumped `@version`.
- `node --test scripts/*.test.mjs` runs the tests of the message scripts.
- `node scripts/build-site.mjs` builds the install page into `dist/violentmonkey-scripts/index.html` from the scripts' headers.
- `.github/workflows/deploy.yml` builds and deploys the page to Cloudflare (`tools/cloudflare/`) on every push to main.

## License

[MIT](LICENSE). It covers every version of the repository, including commits made before the license file was added.

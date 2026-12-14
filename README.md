# violentmonkey-scripts

Userscripts for [Violentmonkey](https://violentmonkey.github.io/). Each `.user.js` file at the root is one script.

## Installing

[hazylua.dev/violentmonkey-scripts](https://hazylua.dev/violentmonkey-scripts/) lists every script with an Install button. Opening a script's raw URL, such as `https://raw.githubusercontent.com/hazylua/violentmonkey-scripts/main/<name>.user.js`, does the same. Each script's `@downloadURL` and `@updateURL` point at that raw URL, so Violentmonkey updates installed copies when `@version` goes up on main.

## Working on the scripts

- `node scripts/check-userscripts.mjs` checks headers and syntax. With `--base <ref>` it also checks that every changed script bumped `@version`.
- `node scripts/build-site.mjs` builds the install page into `dist/violentmonkey-scripts/index.html` from the scripts' headers.
- `.github/workflows/deploy.yml` builds and deploys the page to Cloudflare (`tools/cloudflare/`) on every push to main.

## License

[MIT](LICENSE). It covers every version of the repository, including commits made before the license file was added.

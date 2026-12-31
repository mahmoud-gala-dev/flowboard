# Source

The buildable source is committed twice, and both copies are identical:

- `source/` — the unpacked tree (`package.json`, vite config, entry html, `src/**`, `tests/**`)
- `*-source.b64` — the same tree as a base64 gzip tar, if you prefer to unpack it

```bash
node unpack-source.mjs flowboard-source.b64 ./src-tree   # or flowspace-source.b64
cd src-tree && npm install
npx vite build --config vite.board.min.config.js         # space: vite.space.min.config.js
```

Then publish `dist/*/assets/*.js` as `app.js`, `assets/*.css` as `app.css`, and a small
`index.html` that loads `./app.js` and `./app.css` (that is what the live site serves).

Tests (no dependencies, Node 18+):

```bash
cd source && node --test tests/*.test.mjs
```

Layout: `src/shared` (store, i18n, UI kit, drag & drop, Trello export) + `src/board` or `src/space`.

Note: the published `app.css` carries small hand edits (list width, board canvas scrolling)
that are not in `src/board/trello.css`; rebuilding CSS from source would revert them, so
publish `app.js` only until those rules are ported back into the source.

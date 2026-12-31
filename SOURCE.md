# Source

The buildable source is committed twice, and both copies are identical:

- `source/` — the unpacked tree (`package.json`, vite config, entry html, `src/**`, `tests/**`)
- `flowboard-source.b64` — the same tree as a base64 gzip tar, if you prefer to unpack it

```bash
node unpack-source.mjs flowboard-source.b64 ./src-tree
cd src-tree && npm install
npx vite build --config vite.board.min.config.js
```

Publishing: copy `dist/board-min/assets/*.js` to `app.js` and `dist/board-min/assets/*.css` to
`app.css` at the repo root. `index.html` loads `./app.js` + `./app.css`.

`bg/` holds the ready-made photo backgrounds (10 JPEGs, 1400x875). They are published next to
`app.css`; the board background code references them as `bg/<name>.jpg`, so a local build needs
that folder copied alongside `index.html`.

Tests (no dependencies, Node 18+):

```bash
cd source && node --test tests/*.test.mjs     # 56 tests
```

Layout: `src/shared` (store, i18n, UI kit, drag & drop, Trello export/import) + `src/board`
(board app, seed, backgrounds, `views.jsx` = calendar/timeline/dashboard UI, `viewdata.js` = their
pure date/count helpers) + `tests`.

Backgrounds: `src/board/backgrounds.js` mirrors Trello's own model — `background` id
(9 solid colours, 8 gradients, 10 photos, or `custom`), `backgroundText` (light/dark board text)
and `backgroundTile` (tile instead of fill). The app applies them to the board header and canvas
and to the boards-list tiles.

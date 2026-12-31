# Source

The buildable source is committed twice:

- `flowboard-source.b64` — **the authoritative current tree** as a base64 gzip tar (`package.json`,
  vite config, entry html, `src/**`, `tests/**`, `e2e/**`)
- `source/` — the unpacked tree from the previous full upload; it is the same layout but lags the
  bundle after a browser-only publish. Refresh it with the command below before editing from it.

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
cd source && node --test tests/*.test.mjs     # 65 tests
```

Layout: `src/shared` (store, i18n, UI kit, drag & drop, Trello export/import, plus the new
`backup.js` = snapshots + gist sync, `butler.js` = automation engine, `csv.js` = cards <-> CSV,
`icsimport.js` = iCalendar reader, `notify.js` = reminder timing + notifications, `files.js` =
attachment blobs and image compression) + `src/board` (board app, seed, backgrounds, `views.jsx` =
calendar/timeline/dashboard UI, `viewdata.js` = their pure date/count helpers, and the panels
`BackupPanel.jsx`, `InboxModal.jsx`, `ButlerPanel.jsx`, `CalendarPanel.jsx`, `TemplatesPanel.jsx`)
+ `tests` (65 tests) + `e2e/` (Playwright run against the live or a local build).

Backgrounds: `src/board/backgrounds.js` mirrors Trello's own model — `background` id
(9 solid colours, 8 gradients, 10 photos, or `custom`), `backgroundText` (light/dark board text)
and `backgroundTile` (tile instead of fill). The app applies them to the board header and canvas
and to the boards-list tiles.

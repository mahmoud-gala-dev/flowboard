# Flowboard vs Trello — feature review (31 Dec 2026)

Second review, checked against Trello's own help pages (support.atlassian.com/trello: *Change a board
background*, *Add a card cover*, *Create and customize a board*) and Trello's board API
(`prefs/background`, `prefs/backgroundBrightness`, `prefs/backgroundTile`, `backgroundTopColor`,
`backgroundBottomColor`). ✅ = built in Flowboard, ➕ = added in this pass, ❌ = not built.

## Backgrounds (Trello's model, mirrored)

| Trello | Flowboard |
| --- | --- |
| Change background from the board menu: Colors / Photos / Custom | ➕ same three tabs in the board menu |
| 9 solid board colours (blue #0079BF, orange, green, red, purple, pink, lime, sky, grey) | ➕ all nine with Trello's hex values |
| Gradients named "<colour> gradient" | ➕ 8 gradients (blue, dark blue, teal, green, purple, pink, orange, grey) |
| Photos (Trello searches Unsplash) | ➕ 10 ready-made photos shipped in `bg/` (mountains, forest, beach, waterfall, night forest, clouds, blossom, meadow, desert, coastal town) |
| Custom upload, tile vs fill, light/dark board text | ➕ upload (up to 4 MB), fill/tile, light/dark text |
| `backgroundBrightness` — board text follows the background | ➕ text colour is per board, independent of the app's light/dark mode, and defaults from each photo's measured brightness |
| AI-generated backgrounds (10 credits/month) | ❌ needs a model key |
| Boards list shows each board's background | ➕ tiles use the board's own background |

## Card covers

| Trello | Flowboard |
| --- | --- |
| 10 cover colours | ➕ the same ten Trello colours |
| Photo covers (upload / Unsplash) | ➕ the 10 shipped photos, plus an image URL |
| Cover size: half (details visible) / full (details hidden) | ➕ half/full per card |
| Colorblind-friendly cover patterns | ❌ |
| AI cover generation | ❌ |

## Board features

| Trello | Flowboard |
| --- | --- |
| Boards, lists, cards, drag & drop | ✅ (mouse + touch, free pan with Space, auto-scroll) |
| Labels, checklists, due dates, members, comments, attachments | ✅ |
| Reminders, card templates, custom fields | ✅ |
| Card archive, list archive, bulk actions, activity log | ✅ |
| Search, filters (label / member / due), command palette | ✅ |
| Board and Table views | ✅ |
| Calendar / Timeline / Map / Dashboard views | ➕ Calendar (month grid, day panel, drag a card to another day), Timeline (start→due bars, day/week/month zoom, grouped by list or label, drag to reschedule) and Dashboard (cards per list, cards per label, due soon, overdue, completed per week). Map ❌ |
| Butler automation | Partial — two built-in rules |
| Power-Ups (Slack, Drive, Jira…) | ❌ needs a server and integrations |
| Card mirroring, card aging, card counts | ❌ |
| Workspaces, guests, permissions | ❌ single local user |
| Notifications / watch | ❌ |
| JSON export + import (Trello format, labels round-trip) | ✅ |
| Undo / redo, Arabic + English RTL, dark mode | ✅ |

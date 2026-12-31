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

## Third pass — the ten gaps (31 Dec 2026)

| # | Gap | Flowboard now |
| --- | --- | --- |
| 1 | Data only in the browser | Automatic snapshots in a **separate** IndexedDB (`flow-suite-backups`): one per edit (debounced) plus one per day, last 20 kept, one-click restore, restore always saves the current state first. Optional automatic JSON export on a 1/7/30-day interval. Optional sync through a **private GitHub gist**: token kept in this browser only, "Test connection", Push, Sync (newest `updatedAt` wins, a snapshot is saved before a remote copy replaces the local one), and the token is stripped from every push and export. |
| 2 | Reminders were cosmetic | Card gets a due **time** and a reminder that is either an offset (at due time / 1 h / 1 d / 2 d before) or an exact date+time. A ticker (every 30 s while the app is open) writes an unread entry into the inbox and fires a real browser notification through the service worker after the user grants permission. |
| 3 | Butler had two fixed rules | Rules with a trigger (card added / moved / updated / due date reached / checklist completed), any number of conditions (list, label, member, title, due state, done, checklist state) and any number of actions (add/remove label, assign member, move to list, complete/reopen, set due, add checklist item, comment). Editor with edit/duplicate/disable/delete plus a run log of the last 200 executions. The two original rules still work. |
| 4 | One checklist per card | Any number of named checklists per card, each item can carry its own due date and assignee, a checklist can be copied, and items (or a whole checklist) can be moved to another card. |
| 5 | 700 KB attachments, no preview | Up to **10 MB** per file. Images above 600 KB are scaled to 1600 px and re-encoded as JPEG before saving; blobs live in their own IndexedDB store, attachments show a thumbnail, size and whether they were compressed, plus browser storage used and a cleaner for unreferenced files. |
| 6 | Search did not open cards | The palette opens the card itself, searches title, description, checklists, comments and attachment names, highlights every match, shows a snippet of the matching text, and understands `label:` `list:` `board:` `status:` `due:` `member:`. |
| 7 | No single inbox | Inbox modal with unread notifications, due/overdue cards and quick notes; notes can become cards in any list. Global quick capture (`Ctrl+Shift+N`) saves a note or a card from anywhere in the app. |
| 8 | Calendar export only | `.ics` export per board, a **subscription link** (the feed is published to a public gist and the raw URL is stable, so Google/Apple Calendar can subscribe), and import from an `.ics` file or URL into any list, keeping date and time. |
| 9 | Bulk was done/archive only | Multi-select with select-all, then move to list, add label, set due date, complete, reopen, archive or delete, each with an Undo in the toast. |
| 10 | Templates and CSV | Save any board as a reusable template (library with built-in and saved templates), export the board's cards to CSV and import CSV rows back (quoted fields, embedded newlines, labels/members by name, checklist items, comments). |

Tests: `node --test tests/*.test.mjs` — 65 tests (9 new for the automation engine, CSV, iCalendar, reminders and backup decisions).

# Copilot instructions - erp-sync-demo

A demo of reading from an ERP and never writing to it: a sync job copies changed orders every few minutes into one screen.
All data is made up. Never add real customer names, part numbers or prices.

## Layout
- `src/erp-mock.js`: the fake ERP. It has **read methods only** and returns frozen copies. Never add a write method.
- `src/sync.js`: one sync pass (`syncOnce`) and the timer (`startSync`). Passes never overlap.
- `src/readiness.js`: the readiness gate (raw material, fixtures, measuring tools, programming, drawing approval).
- `src/store.js`: the JSON-file store for the synced copy (`data/`, git-ignored).
- `src/server.js` and `public/index.html`: the one screen.
- When changing `public/index.html`, use the Playwright MCP server to check the screen.

## Rules
- Plain JavaScript (ES modules), Node 20+, **no runtime dependencies**. Ask before adding any package.
- Tests use the built-in `node:test` and `node:assert/strict`. Every change comes with a test. Run `npm test` before committing.
- Work on a branch and open a pull request. Ori merges.
- Keep functions small and documented with a one-line JSDoc comment.
- Use "-" for dashes in text, never long dashes.
- Reply to Ori in Hebrew. Code, comments and the README stay in English.
- The sync is read-only toward the ERP. Any change that writes to the ERP is a bug, even in the demo.
- Keep current time out of cached or hashed response bodies; test with two different clocks.
- Use `replaceState` while typing and `pushState` for explicit choices.
- Pass ERP strings in exports through `csvField`.

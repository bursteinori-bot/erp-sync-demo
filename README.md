# erp-sync-demo

**Read from the ERP. Never write to it.**

A small, working demo of a pattern I use with manufacturing clients: the ERP stays the source of truth,
a sync job copies what changed every few minutes, and the team gets **one screen** instead of paper routing cards and Excel.

All data here is made up. The fake ERP has no write methods, and it hands out frozen copies, so the sync cannot change it even by mistake.

## What it shows

- **Read-only sync** (`src/sync.js`): reads only the orders changed since the last pass, never overlaps two passes.
- **A readiness gate** (`src/readiness.js`): an order goes to the floor only when raw material, fixtures, measuring tools and programming are ready and the drawing is approved.
- **One screen** (`public/index.html`): blocked orders and ready orders, with what is missing on each card,
  the last changes at the gate, and a red warning when the sync is more than two intervals late.
- **Prometheus metrics** (`GET /metrics`): sync freshness, ready/blocked/overdue order gauges, and successful
  sync run and changed-order counters since the server started.
- **Adapters** (`src/adapters.js`): two additional fake ERPs with different field names (`src/erp-mock-b.js`
  and `src/erp-mock-c.js`) run through the same sync, unchanged. Adding an ERP means adding an adapter, not
  touching the sync.

## Run it

```bash
npm start            # http://localhost:8080
SYNC_MINUTES=1 npm start
ERP=b npm start      # the same screen, fed by the second fake ERP
ERP=c npm start      # the same screen, fed by the third fake ERP
```

`DEMO_TICK_SECONDS` controls how often the fake ERP "changes" (default 20 seconds).

## Configuration

- `PORT` sets the server port (default `8080`).
- `SYNC_MINUTES` sets the sync interval in minutes (default `5`).
- `DEMO_TICK_SECONDS` sets how often the fake ERP changes (default `20`).
- `ERP` selects the fake ERP (`a`, `b`, or `c`; default `a`).
- `DATA_DIR` sets the directory for the synced JSON store (default `data/`).
- `TZ_NAME` sets the time zone used to determine the overdue date (default `Asia/Jerusalem`).

## Test

```bash
npm test
```

No dependencies. Node 20 or later.

## License

MIT

---
applyTo: "src/sync.js,src/erp-mock.js,src/store.js"
---
- `syncOnce` reads only rows changed since `lastSync` and must stay idempotent: running it twice changes nothing the second time.
- Keep the ERP adapter interface small (`listOrders({ since })`) so a real adapter (SAP Business One, Priority) can replace the mock.
- Inject time (`now`) instead of calling `Date.now()` directly, so tests stay deterministic.

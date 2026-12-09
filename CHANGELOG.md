# Changelog

## Unreleased

## 0.3.0 - 2026-12-09

### Added
- Add a health endpoint for sync monitoring (#28)
- Add customer filtering to the screen and orders API (#32)
- Filter customer CSV exports (#34)
- Search orders by number or part (#36)

### Fixed
- Neutralize formula-like CSV fields (#40)
- Sync re-reads a 5-second overlap so changes at the lastSync boundary are not missed (#42)

### Changed
- Remove the `now` field from `/api/orders`; clients should use the response `Date` header (#38)
- Add ETags so unchanged order responses are not resent (#38)

## 0.2.0 - 2026-12-08

### Added
- Add CSV export for orders (#24)
- Show order counts in the header (#20)
- Sort orders and mark overdue orders (#16)
- Add the ERP C adapter (#12)
- Show readiness gate progress on order cards (#8)
- Add drawing approval to the readiness gate (#6)
- Add order history, a second ERP adapter, and a late-sync warning (#4)

### Fixed
- Preserve store errors and escape document numbers (#22)
- Use the local date when determining overdue orders (#18)
- Prevent order cards from overflowing on phone-width screens (#4)

### Changed
- Document ERP C and Playwright MCP (#14)
- Add a prompt for the new ERP adapter (#10)
- Document drawing approval in Copilot instructions (#6)

## 0.1.0

First release

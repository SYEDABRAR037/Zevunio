# Opportunity search and filters

The protected `/explore` route and dashboard call the user-scoped `search_opportunities` RPC. It applies current access checks and database Row Level Security. Search results are not cached publicly. The browser receives only a bounded page of authorized rows and short-lived signed poster URLs.

## Search behavior

Search covers indexed opportunity title, description, location and additional related category, type, host, subject-interest and skill labels. The implementation combines PostgreSQL full-text search with bounded case-insensitive related-label matching. Results never require downloading the opportunity catalog into the browser.

## Filters

The URL carries search and filter selections for refreshable, shareable state. Supported filters include broad category, opportunity type, participation mode, online/offline/hybrid format, Indian state, city, free-only or paid-only, registration open/opening soon, event-date range and registration-deadline range. Local date values are converted to explicit India Standard Time bounds. Invalid and inverted ranges are rejected. The interface also offers reset and sorting controls.

Sort choices are recommended, recent, closing soon and upcoming event. Search accepts pages of up to 50 records and offsets up to 5,000. No unbounded query is accepted. Result cards show a loading/error/empty state through server-rendered navigation and offer a retry path after query failure.

The current database models state and city filters. District text participates in search and display but is not a standalone filter yet.

## Indexes and performance review

The migrations add a generated `tsvector` with a GIN index, related catalog name indexes, deadline/opening/type/event indexes and association-table indexes. Use `EXPLAIN (ANALYZE, BUFFERS)` with representative local data before changing indexes. Small synthetic samples may correctly use sequential scans, so query plans must be interpreted at realistic scale. The larger isolated synthetic search check and its measured result are recorded in `TESTING.md`.

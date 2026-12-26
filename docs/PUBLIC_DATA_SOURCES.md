# Public reference data

## Institution directory snapshot

The public source snapshot may include `supabase/reference-data/wikidata-institutions-2026-12-15.csv`. Wikidata states that its structured data is released under CC0. The file is a point-in-time, India-scoped snapshot dated 15 December 2026, with Wikidata QIDs retained so records can be traced to their source. The import keeps these records supplementary and unverified. It does not establish institutional recognition, student affiliation, campus location, or organiser authority.

Wikidata does not require attribution under CC0, but Zevunio retains source names and source links for traceability. Include a visible `Source: Wikidata` attribution in any public directory experience derived from this dataset and retain the data-access link below.

- [Wikidata data access and licensing](https://www.wikidata.org/wiki/Wikidata:Data_access)
- [Wikidata structured data licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)

## Sources omitted from the public snapshot

The private development repository contains `supabase/reference-data/institutions.csv`, a two-record manually curated subset checked against Savitribai Phule Pune University and institution-published material. The source references support factual review, but no redistribution grant was confirmed for this compiled file. It must stay out of a public repository until the relevant permission is documented. The public setup and default import do not depend on it.

Other official directories reviewed in the private project were interactive, restricted, stale, or did not provide confirmed bulk redistribution terms. They are not included as copied datasets. In particular, public accessibility of an institution directory is not treated as permission to republish a bulk extraction.

## Import

The default local command imports only the CC0 Wikidata snapshot and is idempotent by source identifier. It does not delete source records missing from a later snapshot. The importer is guarded to the named local Supabase Docker database and refuses remote targets.

```sh
npm run db:import:institutions -- --dry-run
npm run db:import:institutions
```

Review data quality before displaying results as trusted institution facts. The snapshot has incomplete location fields and supplementary aliases, and it is not a complete or authoritative national register.

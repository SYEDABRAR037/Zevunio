# Indian higher-education institution directory

## Data-source review

The [AISHE Higher Education Institution Directory](https://dashboard.aishe.gov.in/hedirectory/) is the official interactive directory for colleges, universities and standalone institutions. At the time of review, the AISHE site listed the 2023–24 final report as its latest survey report and the AISHE survey for 2025–26 as open. The 2023–24 report was released on 8 July 2026, as documented by the [AISHE report page](https://aishe.gov.in/document/aishe-final-report-2023-24/) and the [Press Information Bureau release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2282525&lang=1&reg=1). The report and its Excel companion are survey outputs, not a current machine-readable directory export of individual institutions.

The current AISHE site policy says website material may not be reproduced without Ministry permission and refers requests for other use to the Department of Higher Education. See [AISHE website policies](https://aishe.gov.in/website-policies/). The [data.gov.in college catalog](https://data.gov.in/catalog/list-colleges-aishe-survey) is published and last updated 17 August 2015 under the [Government Open Data License—India](https://data.gov.in/Godl). Its listed college resources are from the 2011–12 and 2012–13 surveys, too old to represent the latest directory.

No current nationwide machine-readable directory with clearly established redistribution permission was available from these sources during this implementation. The current development import is therefore a small, manually verified, source-linked subset. Its rows are explicitly marked `permission-review-required`. That status is not approval to redistribute or use the records in a production service. Obtain written permission or an authorised current feed before external release.

## Current development coverage

The CSV contains two institutions in Maharashtra, checked on 15 December 2026:

| Institution | Source-verified details | Coverage |
| --- | --- | --- |
| Savitribai Phule Pune University | Official university site and listing. The CSV records the verified `SPPU` alias. | Pune district, Maharashtra |
| Army Institute of Technology | Official AIT material and [SPPU College Search](https://bcud.unipune.ac.in/utilities/college_search/All_Colleges.aspx) verify its Pune location and engineering affiliation. The AIT NAAC document identifies AISHE code `C-42054`; the SPPU directory identifies Puncode `CEGP011130`; AIT's 2025 prospectus describes its SPPU affiliation and `AIT` name. See the [AIT NAAC document](https://www.aitpune.com/NAAC_AppealWork_2025/Qlm/NAAC_Reaccrediation_Appeal_721.pdf), [2025 prospectus](https://www.aitpune.com/Documents/Admissions/2025-26/PROSPECTUS-2025.pdf) and [ownership statement](https://www.aitpune.com/Documents/naacreports/SSR2024/Criteria2/2_1_2_2_CommnbyGovtCat.pdf). | Pune district, Maharashtra |

This is coverage of one state only. It is not a complete Maharashtra directory and must not be described as nationwide coverage. The set of valid state/territory names in the importer is input validation only, not evidence that those regions have records.

## Storage and search model

Existing `colleges` UUIDs are preserved. New reference columns store institution type, ownership, AISHE code, source-specific ID, district, source links, optional upstream update date, local source-check date, license review state and affiliating university. A separate `college_aliases` table stores aliases with the source and URL that support them. Unique constraints protect normalized aliases, AISHE codes and source IDs. The importer does not delete a record because a later source export omits it.

`search_colleges` ranks exact and prefix names, partial names, aliases and location matches. PostgreSQL trigram indexes provide typo tolerance. `/api/onboarding/colleges` is authenticated, no-store and paginated. It uses the signed-in user's RLS context, so unverified students can complete onboarding while anonymous access remains denied. The full directory is never transferred to the browser.

The general academic programme catalogue is stored separately in `academic_branches` with `college_id IS NULL`. Results are labeled as general options and do not claim that a specific institution offers them. Institution-specific entries may be added only with reliable sourced data.

If both institution-specific and general programme searches have no match, a student can send a pending programme request. The request is visible only to the requester and authorised reviewers. It is never added automatically. A reviewer must provide an official HTTPS source and a typical duration before approval creates an institution-specific option. Rejected requests remain in the review history, and decisions do not alter student verification.

Directory inclusion, alias matching and institution requests do not verify student enrollment or organiser authority. Student identity verification remains a separate reviewer-controlled workflow.

## Import and validation

The repeatable CSV lives at `supabase/reference-data/institutions.csv` and is separate from `supabase/seed.sql`, which remains synthetic test data.

```sh
npm run db:import:institutions -- --dry-run
npm run db:import:institutions
npm run db:test:directory
```

Validation rejects malformed columns, unsupported state/territory names, invalid URLs, duplicate normalized names/locations, duplicate AISHE codes and duplicate aliases. The importer reports source count, affected records, states and license review status. It only writes through the running `supabase_db_Zevunio` Docker container and does not accept a remote database URL. Its upsert key uses AISHE/source IDs or the normalized official name and location. Repeated imports update records and aliases idempotently while preserving college UUIDs. Missing entries are not automatically deleted or marked inactive.

Before expanding the CSV, record the authoritative source URL, the date the source itself was updated where known, a separate local `source_checked_at` date, the license/permission evidence and the facts that support each alias and affiliation. Unknown source update dates remain null. Ask the data owner and counsel to approve redistribution before production use.

## Open data and privacy decisions

- Obtain an official current nationwide export, API agreement or written permission from the relevant data owner.
- Confirm license scope for copying, transformations, caching, display attribution and downstream mobile clients.
- Add a refresh process and documented correction/appeal process without automatically deleting records.
- Expand to all states and union territories only from verified sources and publish measured record counts by source and date.
- Review student-submitted additions against official sources before accepting them. Keep pending requests out of the directory and out of verification decisions.

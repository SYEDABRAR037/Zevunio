# Indian institution reference directory

## Scope and provenance

The directory is a searchable reference aid. A listed institution, alias, location or website is not proof of student enrolment, institutional recognition or organiser authority. Students may search while unverified, but identity access remains gated by the independent verification workflow.

`colleges` reuses the existing institution IDs and keeps source fields for the source identifier, source name and references, source update/check dates, license state, source location labels, website candidates and provenance status. Student-entered details stay in `student_profiles` and are never imported automatically. Wikidata locations are retained as source labels because they do not reliably identify a campus city or district. Candidate websites are not promoted to `website_url`. Aliases imported from Wikidata are marked `supplementary_unverified`.

## Current local import and coverage

The repeatable national snapshot [`wikidata-institutions-2026-12-15.csv`](../supabase/reference-data/wikidata-institutions-2026-12-15.csv) contains 26,281 unique Wikidata QIDs. The local import reported 22,696 college-class records, 1,207 university-class records, 2,376 school-class records and two institute-class records. It imported 14 supplementary alternate labels. These types reflect the source query's structured classifications and have not been independently checked against Indian recognition authorities.

The snapshot contains direct exact state or union-territory labels for 35 of 36 Indian regions: all 28 states and seven union territories. Ladakh is missing from the snapshot's direct state labels. The import does not infer a state from a district or a parent's location. Many items have no state, district or city field. The 35 labels present are Andaman and Nicobar Islands, Andhra Pradesh, Arunachal Pradesh, Assam, Bihar, Chandigarh, Chhattisgarh, Dadra and Nagar Haveli and Daman and Diu, Delhi, Goa, Gujarat, Haryana, Himachal Pradesh, Jammu and Kashmir, Jharkhand, Karnataka, Kerala, Lakshadweep, Madhya Pradesh, Maharashtra, Manipur, Meghalaya, Mizoram, Nagaland, Odisha, Puducherry, Punjab, Rajasthan, Sikkim, Tamil Nadu, Telangana, Tripura, Uttar Pradesh, Uttarakhand and West Bengal.

The local database had two synthetic seed records before the source imports. The curated CSV adds two source-linked Maharashtra records, giving four rows before the national snapshot. After importing the snapshot, the database contains 26,285 total rows, including the two synthetic seed records, two curated source records and 26,281 Wikidata records. The two curated records are Savitribai Phule Pune University and Army Institute of Technology. AIT's AISHE code `C-42054`, SPPU board identifier `CEGP011130`, official website and Pune location were checked against the official AIT material and SPPU college directory. Directory inclusion still does not verify a student's identity.

Wikidata dry-run normalization reported 24 possible exact duplicate name/location labels. The importer records the warning and does not merge different campuses or entities. The repeat import updated the same 26,281 QID-keyed rows and created no duplicate aliases. It does not delete a record missing from a later snapshot.

## Source and license review

| Source | Finding | Use in this import |
| --- | --- | --- |
| [Wikidata data access](https://www.wikidata.org/wiki/Wikidata:Data_access) | Structured data is released under CC0. The query used India-scoped educational entities and exact education-institution class identifiers. Snapshot date is 15 December 2026. | Imported as supplementary, unverified reference data. QID and source URLs are retained. It is not evidence of official recognition. |
| [AIKosh AISHE university dataset](https://aikosh.indiaai.gov.in/home/datasets/details/all_universities_as_per_aishe_dashboard.html) | The dataset page identifies the Ministry of Education, OGL-India and a dataset version dated 19 September 2025. Its unauthenticated download redirected to login and the advertised object returned access denied. | Not imported. No sign-in or access control was bypassed. |
| [AISHE directory](https://dashboard.aishe.gov.in/hedirectory/) and [AISHE homepage](https://aishe.gov.in/) | The directory is a search interface. AISHE's [website policy](https://aishe.gov.in/website-policies/) limits reproduction without Ministry permission. AISHE's latest report was not available as a machine-readable directory export through this review. | Not bulk-copied. Seek an authorised export or permission. |
| [data.gov.in college catalog](https://data.gov.in/catalog/list-colleges-aishe-survey) | Catalog metadata identifies OGL-India and an update date of 17 August 2015. This legacy resource does not establish a current nationwide directory. | Not imported as a current source. |
| [UGC university directory](https://www.ugc.gov.in/universitydetails) | Interactive directory; no clear bulk redistribution permission or machine-readable export was confirmed. | Not scraped. |
| [AICTE approved institution dashboard](https://facilities.aicte-india.org/dashboard/pages/angulardashboard.php#!/approved) and [UDISE+ Know Your School](https://kys.udiseplus.gov.in/) | Interactive public tools; bulk download and reuse terms were not established during this import. | Not scraped or queried around access controls. |
| [University of Pune college directory](https://bcud.unipune.ac.in/utilities/college_search/All_Colleges.aspx) and AIT's official materials | Used to verify the two curated Maharashtra records and AIT identifiers. The curated CSV keeps source references and marks redistribution review required. | Two manually sourced reference records, kept separate from synthetic seed rows. |

AIKosh's stated OGL-India license is useful evidence, but the file itself could not be retrieved without login. The Wikidata alternative is therefore the only broad snapshot imported for this phase. Nationwide official coverage has not been established.

## Search behavior

`public.search_colleges` returns at most 20 results per request through a signed-in, user-scoped client. Name, alias, state, city, district and source location text use case-insensitive indexed matching, typo similarity and relevance ordering. Exact city/state matches are ranked ahead of institution names that merely contain the location text. The API is authenticated, RLS-backed and `private, no-store`.

The current source snapshot has records for 35 state/UT labels and includes some unverified aliases. Supplementary records are labeled in the student picker. Search should be checked for Army Institute of Technology/AIT/Pune, IIT Bombay, IIT Madras, IIT Hyderabad, University of Delhi/Delhi University, VIT, Anna University, Andhra University, JNTU Hyderabad and JNTU Anantapur. The local Playwright test exercises these inputs. Directory coverage remains incomplete and results may be absent or imprecise where the source has missing or ambiguous location data.

## Repeatable import

The curated, source-linked entries and national snapshot are separate from synthetic fixtures in `supabase/seed.sql`.

```sh
npm run db:import:institutions -- --dry-run
npm run db:import:institutions
npm run db:import:institutions:national -- --dry-run
npm run db:import:institutions:national
npm run db:test:directory
```

The importer validates CSV structure, QIDs, supported labels, dates, URLs, AISHE codes, normalized duplicate keys and aliases. Dry-run reports possible duplicate labels and coverage without database changes. A real import can run only through the named local Zevunio Supabase Docker container. Source-key upserts are idempotent, retain existing UUIDs and affiliations, and never remove institutions. Similar names and campuses are not automatically merged.

## Outstanding work

- Obtain an authorized, current, machine-readable AISHE or AICTE feed and confirm reuse, attribution, refresh and redistribution terms.
- Validate Wikidata entities against authoritative sources before presenting them as trusted or claiming recognition.
- Resolve the missing Ladakh coverage and review city/district mappings, aliases and duplicate candidates.
- Add a trusted source refresh and correction workflow with a human-reviewed merge process.
- Complete privacy review for student-submitted academic details and under-18 student support before any real document intake.

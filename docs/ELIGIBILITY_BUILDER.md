# Opportunity eligibility

The discovery engine applies eligibility before recommendation ranking. Student decisions use reviewer-approved `verified_*` academic snapshots. Editable student claims, interests and self-reported skills cannot override an academic restriction.

## Database semantics

- `eligibility_mode = unrestricted` means no eligibility groups are present.
- `eligibility_mode = restricted` requires at least one complete group before publication.
- Different groups are combined with AND.
- Typed rows in one group are alternatives and combined with OR.
- Include groups restrict the matching population; exclude groups remove matching rows.
- A `custom` group is descriptive and requires student self-assessment. Zevunio does not represent it as machine-verified.
- Institution, branch, course, academic year/level, stream, state, country and graduation-year conditions use canonical IDs or validated values supported by the existing schema.

## Authoring interface

The six-step organiser authoring form exposes the structured criterion families currently supported by the database and permits multiple selected values for supported institution, course, branch, stream, academic-level/year and location criteria. The complete PostgreSQL model is broader than the UI: not every criterion combination or future organiser-defined rule is exposed. Custom self-assessment text is descriptive; it is not a trusted or machine-verified eligibility rule. The synthetic browser journey checked selection/persistence and a restricted-to-unrestricted draft transition.

The organisation’s optional affiliated college is not currently used as an automatic host-only eligibility shortcut. Adding such a choice requires a current approved affiliation check in both the server action and database operation.

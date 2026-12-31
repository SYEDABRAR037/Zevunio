-- Academic-level-only criteria are useful for eligibility independent of year.
-- Retain the rule that a specified year must always include its education level.
alter table public.opportunity_eligibility
  drop constraint opportunity_eligibility_year_level_pair;
alter table public.opportunity_eligibility
  add constraint opportunity_eligibility_year_level_pair
  check (academic_year is null or education_level is not null);

comment on constraint opportunity_eligibility_year_level_pair on public.opportunity_eligibility is
  'Academic year criteria require an education level. Education-level-only criteria are supported.';

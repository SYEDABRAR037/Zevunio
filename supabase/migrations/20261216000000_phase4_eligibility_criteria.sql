-- Additive eligibility dimensions for opportunity discovery.
-- Values are committed in this migration before the next migration uses them.
alter type public.eligibility_criterion add value if not exists 'course';
alter type public.eligibility_criterion add value if not exists 'education_level';
alter type public.eligibility_criterion add value if not exists 'stream';
alter type public.eligibility_criterion add value if not exists 'graduation_year';

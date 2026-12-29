-- Keep every active general course that requires a specialisation selectable.
-- These records are generic directory choices, not claims about offerings at
-- a selected institution.
insert into public.academic_branches(course_id,name,discipline,is_active)
select c.id,requested.name,c.discipline,true
from (values
  ('ba-llb','General'),('ba-llb','Other'),
  ('bba-llb','General'),('bba-llb','Other'),
  ('bcom-llb','General'),('bcom-llb','Other'),
  ('integrated-degree','General'),('integrated-degree','Other')
) as requested(course_code,name)
join public.academic_courses c on c.code=requested.course_code and c.is_active
where not exists (
  select 1 from public.academic_branches b
  where b.course_id=c.id and b.college_id is null and lower(btrim(b.name))=lower(btrim(requested.name))
);

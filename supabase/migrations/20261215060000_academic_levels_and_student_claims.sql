-- Flexible education-level modelling, student-entered institution claims and
-- a general Indian academic-course directory. Existing IDs and snapshots stay intact.

do $$ begin
  create type public.academic_education_level as enum (
    'higher_secondary','undergraduate','postgraduate','doctoral','professional','vocational','integrated','other'
  );
exception when duplicate_object then null; end $$;

create table public.indian_states (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 100),
  region_kind text not null check (region_kind in ('state','union_territory')),
  created_at timestamptz not null default statement_timestamp()
);
insert into public.indian_states(name,region_kind) values
 ('Andhra Pradesh','state'),('Arunachal Pradesh','state'),('Assam','state'),('Bihar','state'),
 ('Chhattisgarh','state'),('Goa','state'),('Gujarat','state'),('Haryana','state'),
 ('Himachal Pradesh','state'),('Jharkhand','state'),('Karnataka','state'),('Kerala','state'),
 ('Madhya Pradesh','state'),('Maharashtra','state'),('Manipur','state'),('Meghalaya','state'),
 ('Mizoram','state'),('Nagaland','state'),('Odisha','state'),('Punjab','state'),
 ('Rajasthan','state'),('Sikkim','state'),('Tamil Nadu','state'),('Telangana','state'),
 ('Tripura','state'),('Uttar Pradesh','state'),('Uttarakhand','state'),('West Bengal','state'),
 ('Andaman and Nicobar Islands','union_territory'),('Chandigarh','union_territory'),
 ('Dadra and Nagar Haveli and Daman and Diu','union_territory'),('Delhi','union_territory'),
 ('Jammu and Kashmir','union_territory'),('Ladakh','union_territory'),('Lakshadweep','union_territory'),
 ('Puducherry','union_territory')
on conflict (name) do update set region_kind = excluded.region_kind;
alter table public.indian_states enable row level security;
revoke all on public.indian_states from public, anon, authenticated;
grant select on public.indian_states to authenticated;
create policy indian_states_student_reviewer_read on public.indian_states for select to authenticated
  using (private.has_role('student') or private.can_review());

create table public.academic_courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  name text not null check (char_length(name) between 2 and 160),
  aliases text[] not null default array[]::text[],
  education_level public.academic_education_level not null,
  course_kind text not null check (course_kind in ('academic','professional','vocational','higher_secondary_stream','integrated')),
  discipline text not null check (discipline in ('engineering','computer_applications','commerce','management','science','arts','humanities','medicine','pharmacy','law','architecture','design','agriculture','veterinary','education','vocational','hospitality','professional','other')),
  minimum_duration_years smallint check (minimum_duration_years between 1 and 8),
  typical_duration_years smallint check (typical_duration_years between 1 and 8),
  maximum_duration_years smallint check (maximum_duration_years between 1 and 8),
  requires_specialisation boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  check ((minimum_duration_years is null and typical_duration_years is null and maximum_duration_years is null)
      or (minimum_duration_years is not null and typical_duration_years is not null and maximum_duration_years is not null
        and minimum_duration_years <= typical_duration_years and typical_duration_years <= maximum_duration_years))
);
create trigger academic_courses_touch before update on public.academic_courses for each row execute function private.touch_updated_at();
create index academic_courses_name_trgm_idx on public.academic_courses using gin (lower(name) extensions.gin_trgm_ops) where is_active;
create index academic_courses_aliases_idx on public.academic_courses using gin (aliases) where is_active;
alter table public.academic_courses enable row level security;
revoke all on public.academic_courses from public, anon, authenticated;
grant select on public.academic_courses to authenticated;
create policy academic_courses_student_reviewer_read on public.academic_courses for select to authenticated
  using (private.has_role('student') or private.can_review());

insert into public.academic_courses(code,name,aliases,education_level,course_kind,discipline,minimum_duration_years,typical_duration_years,maximum_duration_years,requires_specialisation) values
 ('stream-science','Science',array['science stream'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-pcm','PCM',array['physics chemistry mathematics'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-pcb','PCB',array['physics chemistry biology'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-pcmb','PCMB',array['physics chemistry mathematics biology'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-mpc','MPC',array['mathematics physics chemistry'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-bipc','BiPC',array['biology physics chemistry'],'higher_secondary','higher_secondary_stream','science',2,2,2,false),
 ('stream-commerce','Commerce',array['commerce stream'],'higher_secondary','higher_secondary_stream','commerce',2,2,2,false),
 ('stream-mec','MEC',array['mathematics economics commerce'],'higher_secondary','higher_secondary_stream','commerce',2,2,2,false),
 ('stream-cec','CEC',array['civics economics commerce'],'higher_secondary','higher_secondary_stream','commerce',2,2,2,false),
 ('stream-arts','Arts',array['arts stream'],'higher_secondary','higher_secondary_stream','arts',2,2,2,false),
 ('stream-humanities','Humanities',array['humanities stream'],'higher_secondary','higher_secondary_stream','humanities',2,2,2,false),
 ('stream-hec','HEC',array['history economics civics'],'higher_secondary','higher_secondary_stream','humanities',2,2,2,false),
 ('stream-vocational','Vocational',array['vocational stream'],'higher_secondary','higher_secondary_stream','vocational',2,2,2,false),
 ('stream-other','Other stream',array[]::text[],'higher_secondary','higher_secondary_stream','other',2,2,2,false),
 ('btech','B.Tech',array['btech','b tech','bachelor of technology'],'undergraduate','academic','engineering',4,4,4,true),
 ('be','B.E.',array['be','b e','bachelor of engineering'],'undergraduate','academic','engineering',4,4,4,true),
 ('diploma-engineering','Diploma in Engineering',array['engineering diploma','polytechnic diploma'],'vocational','vocational','engineering',3,3,3,true),
 ('mtech','M.Tech',array['mtech','master of technology'],'postgraduate','academic','engineering',2,2,2,true),
 ('me','M.E.',array['me','master of engineering'],'postgraduate','academic','engineering',2,2,2,true),
 ('bca','BCA',array['bachelor of computer applications'],'undergraduate','academic','computer_applications',3,3,4,true),
 ('mca','MCA',array['master of computer applications'],'postgraduate','academic','computer_applications',2,2,3,true),
 ('bsc-computer-science','B.Sc Computer Science',array['bsc computer science','bsc cs'],'undergraduate','academic','science',3,3,4,true),
 ('bsc-information-technology','B.Sc Information Technology',array['bsc it'],'undergraduate','academic','computer_applications',3,3,4,true),
 ('bcom','B.Com',array['bachelor of commerce'],'undergraduate','academic','commerce',3,3,4,true),
 ('bcom-honours','B.Com Honours',array['bcom hons','bachelor of commerce honours'],'undergraduate','academic','commerce',3,3,4,true),
 ('mcom','M.Com',array['master of commerce'],'postgraduate','academic','commerce',2,2,2,true),
 ('bba','BBA',array['bachelor of business administration'],'undergraduate','academic','management',3,3,4,true),
 ('bbm','BBM',array['bachelor of business management'],'undergraduate','academic','management',3,3,4,true),
 ('bms','BMS',array['bachelor of management studies'],'undergraduate','academic','management',3,3,4,true),
 ('mba','MBA',array['master of business administration'],'postgraduate','academic','management',2,2,2,true),
 ('pgdm','PGDM',array['post graduate diploma in management'],'postgraduate','academic','management',1,2,2,true),
 ('bsc','B.Sc',array['bsc','bachelor of science'],'undergraduate','academic','science',3,3,4,true),
 ('bsc-honours','B.Sc Honours',array['bsc hons'],'undergraduate','academic','science',3,3,4,true),
 ('bs','BS',array['bachelor of science'],'undergraduate','academic','science',4,4,4,true),
 ('bs-ms','BS-MS',array['integrated bs ms'],'integrated','integrated','science',5,5,5,true),
 ('msc','M.Sc',array['msc','master of science'],'postgraduate','academic','science',2,2,2,true),
 ('ba','BA',array['bachelor of arts'],'undergraduate','academic','arts',3,3,4,true),
 ('ba-honours','BA Honours',array['ba hons'],'undergraduate','academic','arts',3,3,4,true),
 ('ma','MA',array['master of arts'],'postgraduate','academic','arts',2,2,2,true),
 ('bsw','BSW',array['bachelor of social work'],'undergraduate','academic','humanities',3,3,4,true),
 ('msw','MSW',array['master of social work'],'postgraduate','academic','humanities',2,2,2,true),
 ('mbbs','MBBS',array['bachelor of medicine and bachelor of surgery'],'undergraduate','academic','medicine',5,5,5,false),
 ('bds','BDS',array['bachelor of dental surgery'],'undergraduate','academic','medicine',5,5,5,false),
 ('bams','BAMS',array['ayurveda medicine'],'undergraduate','academic','medicine',5,5,5,false),
 ('bhms','BHMS',array['homeopathy medicine'],'undergraduate','academic','medicine',5,5,5,false),
 ('bums','BUMS',array['unani medicine'],'undergraduate','academic','medicine',5,5,5,false),
 ('bsms','BSMS',array['siddha medicine'],'undergraduate','academic','medicine',5,5,5,false),
 ('bsc-nursing','B.Sc Nursing',array['bachelor of science nursing'],'undergraduate','academic','medicine',4,4,4,false),
 ('gnm','GNM',array['general nursing and midwifery'],'vocational','vocational','medicine',3,3,3,false),
 ('anm','ANM',array['auxiliary nurse midwife'],'vocational','vocational','medicine',2,2,2,false),
 ('bpt','BPT',array['bachelor of physiotherapy'],'undergraduate','academic','medicine',4,4,4,false),
 ('bot','BOT',array['bachelor of occupational therapy'],'undergraduate','academic','medicine',4,4,4,false),
 ('bmlt','BMLT',array['bachelor of medical laboratory technology'],'undergraduate','academic','medicine',3,3,4,false),
 ('bpharm','B.Pharm',array['bachelor of pharmacy'],'undergraduate','academic','pharmacy',4,4,4,false),
 ('dpharm','D.Pharm',array['diploma in pharmacy'],'vocational','vocational','pharmacy',2,2,2,false),
 ('pharmd','Pharm.D',array['doctor of pharmacy'],'professional','professional','pharmacy',6,6,6,false),
 ('mpharm','M.Pharm',array['master of pharmacy'],'postgraduate','academic','pharmacy',2,2,2,true),
 ('llb','LLB',array['bachelor of laws'],'undergraduate','academic','law',3,3,5,true),
 ('ba-llb','BA LLB',array['bachelor of arts and bachelor of laws'],'integrated','integrated','law',5,5,5,true),
 ('bba-llb','BBA LLB',array['business administration and law'],'integrated','integrated','law',5,5,5,true),
 ('bcom-llb','B.Com LLB',array['commerce and law'],'integrated','integrated','law',5,5,5,true),
 ('llm','LLM',array['master of laws'],'postgraduate','academic','law',1,2,2,true),
 ('barch','B.Arch',array['bachelor of architecture'],'undergraduate','academic','architecture',5,5,5,false),
 ('bplan','B.Plan',array['bachelor of planning'],'undergraduate','academic','architecture',4,4,4,true),
 ('bdes','B.Des',array['bachelor of design'],'undergraduate','academic','design',4,4,4,true),
 ('mdes','M.Des',array['master of design'],'postgraduate','academic','design',2,2,2,true),
 ('bfa','BFA',array['bachelor of fine arts'],'undergraduate','academic','arts',3,4,4,true),
 ('mfa','MFA',array['master of fine arts'],'postgraduate','academic','arts',2,2,2,true),
 ('bftech','BFTech',array['bachelor of fashion technology'],'undergraduate','academic','design',4,4,4,true),
 ('bsc-agriculture','B.Sc Agriculture',array['bachelor of science agriculture'],'undergraduate','academic','agriculture',4,4,4,true),
 ('bsc-horticulture','B.Sc Horticulture',array['bachelor of science horticulture'],'undergraduate','academic','agriculture',4,4,4,true),
 ('btech-agricultural-engineering','B.Tech Agricultural Engineering',array['agricultural engineering'],'undergraduate','academic','agriculture',4,4,4,true),
 ('bvsc-ah','BVSc and AH',array['bachelor of veterinary science and animal husbandry'],'undergraduate','academic','veterinary',5,5,5,true),
 ('bfsc','B.F.Sc',array['bachelor of fisheries science'],'undergraduate','academic','agriculture',4,4,4,true),
 ('bed','B.Ed',array['bachelor of education'],'undergraduate','academic','education',2,2,4,true),
 ('med','M.Ed',array['master of education'],'postgraduate','academic','education',2,2,2,true),
 ('deled','D.El.Ed',array['diploma in elementary education'],'vocational','vocational','education',2,2,2,false),
 ('bvoc','B.Voc',array['bachelor of vocation'],'vocational','vocational','vocational',3,3,3,true),
 ('iti','ITI',array['industrial training institute trade'],'vocational','vocational','vocational',1,2,2,true),
 ('diploma','Diploma',array['diploma programme'],'vocational','vocational','other',1,3,3,true),
 ('bhm','BHM',array['bachelor of hotel management'],'undergraduate','academic','hospitality',3,3,4,true),
 ('bhmct','BHMCT',array['hotel management and catering technology'],'undergraduate','academic','hospitality',4,4,4,true),
 ('bsc-hospitality','B.Sc Hospitality and Hotel Administration',array['bsc hospitality'],'undergraduate','academic','hospitality',3,3,4,true),
 ('ca','CA',array['chartered accountancy'],'professional','professional','professional',3,5,8,false),
 ('cma','CMA',array['cost and management accountancy'],'professional','professional','professional',3,4,8,false),
 ('cs','CS',array['company secretary'],'professional','professional','professional',3,3,6,false),
 ('integrated-degree','Integrated degree programmes',array['integrated programme'],'integrated','integrated','other',4,5,8,true),
 ('phd','PhD',array['doctor of philosophy'],'doctoral','academic','other',3,5,8,true),
 ('other-course','Other',array['other academic course'],'other','academic','other',1,3,8,false)
on conflict (code) do update set name=excluded.name,aliases=excluded.aliases,education_level=excluded.education_level,
  course_kind=excluded.course_kind,discipline=excluded.discipline,minimum_duration_years=excluded.minimum_duration_years,
  typical_duration_years=excluded.typical_duration_years,maximum_duration_years=excluded.maximum_duration_years,
  requires_specialisation=excluded.requires_specialisation,is_active=true,updated_at=statement_timestamp();

alter table public.academic_branches add column course_id uuid references public.academic_courses(id) on delete restrict;
alter table public.academic_branches add column is_course_legacy_alias boolean not null default false;
drop index if exists public.academic_branches_general_name_unique_idx;
create unique index academic_branches_legacy_general_name_unique_idx on public.academic_branches(lower(btrim(name)))
  where college_id is null and course_id is null;
create unique index academic_branches_course_name_unique_idx on public.academic_branches(course_id,lower(btrim(name)))
  where college_id is null and course_id is not null;
create index academic_branches_course_search_idx on public.academic_branches(course_id,lower(name))
  where is_active and college_id is null;

-- Preserve all legacy branch UUIDs. These mappings only add course metadata.
update public.academic_branches b set course_id=c.id
from public.academic_courses c
where b.college_id is null and lower(btrim(b.name))=lower(c.name)
  and b.course_id is null and c.course_kind <> 'higher_secondary_stream';
update public.academic_branches b set course_id=c.id,is_course_legacy_alias=true
from public.academic_courses c
where b.college_id is null and b.course_id is null and (
  (c.code='ba' and lower(b.name)='bachelor of arts') or (c.code='bcom' and lower(b.name)='bachelor of commerce')
  or (c.code='bsc' and lower(b.name)='bachelor of science') or (c.code='bba' and lower(b.name)='bachelor of business administration')
  or (c.code='llb' and lower(b.name)='bachelor of laws') or (c.code='mbbs' and lower(b.name)='bachelor of medicine and bachelor of surgery')
  or (c.code='bdes' and lower(b.name)='bachelor of design') or (c.code='btech' and lower(b.name)='bachelor of technology')
  or (c.code='be' and lower(b.name)='bachelor of engineering') or (c.code='barch' and lower(b.name)='bachelor of architecture')
  or (c.code='bed' and lower(b.name)='bachelor of education') or (c.code='bsw' and lower(b.name)='bachelor of social work')
  or (c.code='ma' and lower(b.name)='master of arts') or (c.code='mcom' and lower(b.name)='master of commerce')
  or (c.code='msc' and lower(b.name)='master of science') or (c.code='mba' and lower(b.name)='master of business administration')
  or (c.code='llm' and lower(b.name)='master of laws') or (c.code='mdes' and lower(b.name)='master of design')
  or (c.code='mtech' and lower(b.name)='master of technology') or (c.code='phd' and lower(b.name)='doctor of philosophy')
);
update public.academic_branches b set is_course_legacy_alias=true
where b.course_id is not null and exists (select 1 from public.academic_courses c where c.id=b.course_id
  and lower(b.name)=any(array(select lower(alias_name) from unnest(c.aliases) as aliases(alias_name))));

alter table public.academic_branches drop constraint academic_branches_discipline;
alter table public.academic_branches add constraint academic_branches_discipline check (
  discipline in ('engineering','computer_applications','science','commerce','arts','management','law','medicine','pharmacy','design','architecture','agriculture','veterinary','education','humanities','vocational','hospitality','professional','other')
);

insert into public.academic_branches(course_id,name,discipline)
select c.id,s.name,c.discipline
from (values
 ('btech','Computer Engineering'),('btech','Computer Science and Engineering'),('btech','Information Technology'),('btech','Artificial Intelligence and Machine Learning'),('btech','Artificial Intelligence and Data Science'),('btech','Cybersecurity'),('btech','Data Science'),('btech','Electronics and Communication Engineering'),('btech','Electronics and Telecommunication Engineering'),('btech','Electrical Engineering'),('btech','Electrical and Electronics Engineering'),('btech','Mechanical Engineering'),('btech','Civil Engineering'),('btech','Chemical Engineering'),('btech','Aerospace Engineering'),('btech','Automobile Engineering'),('btech','Biotechnology'),('btech','Mechatronics'),('btech','Robotics and Automation'),('btech','Instrumentation Engineering'),('btech','Production Engineering'),('btech','Other'),
 ('be','Computer Engineering'),('be','Computer Science and Engineering'),('be','Information Technology'),('be','Artificial Intelligence and Machine Learning'),('be','Artificial Intelligence and Data Science'),('be','Cybersecurity'),('be','Data Science'),('be','Electronics and Communication Engineering'),('be','Electronics and Telecommunication Engineering'),('be','Electrical Engineering'),('be','Electrical and Electronics Engineering'),('be','Mechanical Engineering'),('be','Civil Engineering'),('be','Chemical Engineering'),('be','Aerospace Engineering'),('be','Automobile Engineering'),('be','Biotechnology'),('be','Mechatronics'),('be','Robotics and Automation'),('be','Instrumentation Engineering'),('be','Production Engineering'),('be','Other'),
 ('diploma-engineering','Civil Engineering'),('diploma-engineering','Computer Engineering'),('diploma-engineering','Electrical Engineering'),('diploma-engineering','Electronics Engineering'),('diploma-engineering','Mechanical Engineering'),('diploma-engineering','Automobile Engineering'),('diploma-engineering','Other'),
 ('mtech','Computer Science and Engineering'),('mtech','Artificial Intelligence'),('mtech','Data Science'),('mtech','Cybersecurity'),('mtech','Electronics and Communication Engineering'),('mtech','Electrical Engineering'),('mtech','Mechanical Engineering'),('mtech','Civil Engineering'),('mtech','Other'),
 ('me','Computer Science and Engineering'),('me','Electronics and Communication Engineering'),('me','Electrical Engineering'),('me','Mechanical Engineering'),('me','Civil Engineering'),('me','Other'),
 ('bca','General'),('bca','Application Development'),('bca','Data Science'),('bca','Other'),('mca','General'),('mca','Software Engineering'),('mca','Data Science'),('mca','Other'),
 ('bsc-computer-science','General'),('bsc-computer-science','Artificial Intelligence'),('bsc-computer-science','Data Science'),('bsc-computer-science','Other'),('bsc-information-technology','General'),('bsc-information-technology','Networking'),('bsc-information-technology','Cybersecurity'),('bsc-information-technology','Other'),
 ('bcom','General'),('bcom','Accounting'),('bcom','Finance'),('bcom','Taxation'),('bcom','Banking and Insurance'),('bcom','Other'),('bcom-honours','Accounting'),('bcom-honours','Finance'),('bcom-honours','Taxation'),('bcom-honours','Other'),('mcom','General'),('mcom','Accounting and Finance'),('mcom','Taxation'),('mcom','Other'),
 ('bba','General Management'),('bba','Finance'),('bba','Marketing'),('bba','Human Resources'),('bba','Operations'),('bba','Business Analytics'),('bba','Other'),('bbm','General Management'),('bbm','Finance'),('bbm','Marketing'),('bbm','Human Resources'),('bbm','Other'),('bms','General Management'),('bms','Finance'),('bms','Marketing'),('bms','Human Resources'),('bms','Other'),('mba','General Management'),('mba','Finance'),('mba','Marketing'),('mba','Human Resources'),('mba','Operations'),('mba','Business Analytics'),('mba','Other'),('pgdm','General Management'),('pgdm','Finance'),('pgdm','Marketing'),('pgdm','Human Resources'),('pgdm','Operations'),('pgdm','Business Analytics'),('pgdm','Other'),
 ('bsc','General'),('bsc','Mathematics'),('bsc','Physics'),('bsc','Chemistry'),('bsc','Statistics'),('bsc','Biology'),('bsc','Biotechnology'),('bsc','Computer Science'),('bsc','Other'),('bsc-honours','Mathematics'),('bsc-honours','Physics'),('bsc-honours','Chemistry'),('bsc-honours','Statistics'),('bsc-honours','Biology'),('bsc-honours','Biotechnology'),('bsc-honours','Other'),('bs','General'),('bs','Mathematics'),('bs','Physics'),('bs','Chemistry'),('bs','Statistics'),('bs','Other'),('bs-ms','General'),('bs-ms','Biological Sciences'),('bs-ms','Mathematics'),('bs-ms','Physics'),('bs-ms','Other'),('msc','General'),('msc','Mathematics'),('msc','Physics'),('msc','Chemistry'),('msc','Statistics'),('msc','Biology'),('msc','Biotechnology'),('msc','Computer Science'),('msc','Other'),
 ('ba','English'),('ba','Economics'),('ba','Psychology'),('ba','History'),('ba','Sociology'),('ba','Political Science'),('ba','Philosophy'),('ba','Geography'),('ba','Other'),('ba-honours','English'),('ba-honours','Economics'),('ba-honours','Psychology'),('ba-honours','History'),('ba-honours','Sociology'),('ba-honours','Political Science'),('ba-honours','Other'),('ma','English'),('ma','Economics'),('ma','Psychology'),('ma','History'),('ma','Sociology'),('ma','Political Science'),('ma','Other'),('bsw','General'),('bsw','Community Development'),('bsw','Other'),('msw','General'),('msw','Community Development'),('msw','Other'),
 ('bds','General Dentistry'),('bams','General Ayurveda'),('bhms','General Homeopathy'),('bums','General Unani Medicine'),('bsms','General Siddha Medicine'),('bsc-nursing','General Nursing'),('bpt','General Physiotherapy'),('bot','General Occupational Therapy'),('bmlt','General Medical Laboratory Technology'),('bpharm','General Pharmacy'),('mpharm','Pharmaceutics'),('mpharm','Pharmacology'),('mpharm','Pharmaceutical Chemistry'),('mpharm','Pharmacognosy'),('mpharm','Other'),('phd','General'),('phd','Other'),
 ('bplan','Urban and Regional Planning'),('bplan','Other'),('bdes','Product Design'),('bdes','Communication Design'),('bdes','Industrial Design'),('bdes','Fashion Design'),('bdes','Interaction Design'),('bdes','Other'),('mdes','Product Design'),('mdes','Communication Design'),('mdes','Industrial Design'),('mdes','Other'),('bfa','Applied Arts'),('bfa','Painting'),('bfa','Sculpture'),('bfa','Other'),('mfa','Applied Arts'),('mfa','Painting'),('mfa','Sculpture'),('mfa','Other'),('bftech','Apparel Production'),('bftech','Other'),
 ('bsc-agriculture','Agronomy'),('bsc-agriculture','Horticulture'),('bsc-agriculture','Agricultural Economics'),('bsc-agriculture','Other'),('bsc-horticulture','General Horticulture'),('bsc-horticulture','Other'),('btech-agricultural-engineering','Farm Machinery and Power'),('btech-agricultural-engineering','Irrigation and Drainage'),('btech-agricultural-engineering','Other'),('bvsc-ah','Veterinary Medicine'),('bvsc-ah','Animal Husbandry'),('bvsc-ah','Other'),('bfsc','Aquaculture'),('bfsc','Fisheries Resource Management'),('bfsc','Other'),
 ('bed','General Education'),('bed','Special Education'),('bed','Other'),('med','General Education'),('med','Educational Leadership'),('med','Other'),('bvoc','General'),('bvoc','Retail'),('bvoc','Healthcare'),('bvoc','Information Technology'),('bvoc','Other'),('iti','Electrician'),('iti','Fitter'),('iti','Welder'),('iti','Computer Operator and Programming Assistant'),('iti','Other'),('diploma','General'),('diploma','Other'),('bhm','Hotel Management'),('bhm','Tourism Management'),('bhm','Other'),('bhmct','Hotel Management'),('bhmct','Catering Technology'),('bhmct','Other'),('bsc-hospitality','Hospitality Management'),('bsc-hospitality','Hotel Administration'),('bsc-hospitality','Other')
) as s(course_code,name)
join public.academic_courses c on c.code=s.course_code
where not exists (select 1 from public.academic_branches b where b.college_id is null and b.course_id=c.id and lower(btrim(b.name))=lower(btrim(s.name)));

alter table public.colleges drop constraint if exists colleges_institution_type;
alter table public.colleges add constraint colleges_institution_type check (
  institution_type is null or institution_type in ('college','university','institute','standalone','school','junior_college','other')
);
alter table public.colleges drop constraint if exists colleges_source_license_status;
alter table public.colleges add constraint colleges_source_license_status check (
  source_license_status in ('ogd-license-india','cc0','permission-review-required','permission-required','unknown')
);
alter table public.colleges add column source_location_label text check (source_location_label is null or char_length(source_location_label) <= 200),
  add column source_parent_location_label text check (source_parent_location_label is null or char_length(source_parent_location_label) <= 200),
  add column source_website_candidate text check (source_website_candidate is null or source_website_candidate ~ '^https?://[^[:space:]]+$'),
  add column provenance_status text not null default 'unknown' check (provenance_status in ('officially_sourced','reviewer_verified','supplementary_unverified','unknown'));
create index colleges_source_location_trgm_idx on public.colleges using gin (lower(source_location_label) extensions.gin_trgm_ops) where is_active and source_location_label is not null;
create index colleges_source_parent_location_trgm_idx on public.colleges using gin (lower(source_parent_location_label) extensions.gin_trgm_ops) where is_active and source_parent_location_label is not null;
alter table public.college_aliases add column provenance_status text not null default 'officially_sourced'
  check (provenance_status in ('officially_sourced','reviewer_verified','supplementary_unverified','unknown'));

alter table public.student_profiles
  add column education_level public.academic_education_level not null default 'undergraduate',
  add column course_id uuid references public.academic_courses(id) on delete restrict,
  add column custom_course_name text check (custom_course_name is null or char_length(btrim(custom_course_name)) between 2 and 160),
  add column custom_specialisation_name text check (custom_specialisation_name is null or char_length(btrim(custom_specialisation_name)) between 2 and 160),
  add column programme_duration_years smallint check (programme_duration_years is null or programme_duration_years between 1 and 8),
  add column custom_institution_name text check (custom_institution_name is null or char_length(btrim(custom_institution_name)) between 3 and 200),
  add column custom_institution_type text check (custom_institution_type is null or custom_institution_type in ('school','junior_college','college','university','institute','other')),
  add column custom_institution_state text references public.indian_states(name) on update cascade on delete restrict,
  add column custom_institution_city text check (custom_institution_city is null or char_length(btrim(custom_institution_city)) between 2 and 100),
  add column custom_institution_website text check (custom_institution_website is null or custom_institution_website ~ '^https://[^[:space:]]+$'),
  add column verified_education_level public.academic_education_level,
  add column verified_course_id uuid references public.academic_courses(id) on delete restrict,
  add column verified_custom_course_name text,
  add column verified_custom_specialisation_name text,
  add column verified_programme_duration_years smallint check (verified_programme_duration_years is null or verified_programme_duration_years between 1 and 8),
  add constraint student_profiles_higher_secondary_year check (education_level <> 'higher_secondary' or academic_year is null or academic_year between 1 and 2),
  add constraint student_profiles_custom_institution_complete check (
    (custom_institution_name is null and custom_institution_type is null and custom_institution_state is null and custom_institution_city is null and custom_institution_website is null)
    or (custom_institution_name is not null and custom_institution_type is not null and custom_institution_state is not null and custom_institution_city is not null)
  );
create index student_profiles_course_idx on public.student_profiles(course_id,branch_id);
create index student_profiles_education_level_idx on public.student_profiles(education_level,academic_year);

-- Existing rows are mapped only where a name match is exact. Their legacy
-- branch UUIDs and approved snapshots remain untouched.
update public.student_profiles sp set course_id=b.course_id
from public.academic_branches b where sp.course_id is null and sp.branch_id=b.id and b.course_id is not null;
update public.student_profiles sp set verified_course_id=b.course_id
from public.academic_branches b where sp.verified_course_id is null and sp.verified_branch_id=b.id and b.course_id is not null;
update public.student_profiles sp set verified_education_level=sp.education_level
where sp.verified_college_id is not null and sp.verified_education_level is null;

alter table public.opportunity_eligibility add column education_level public.academic_education_level;
update public.opportunity_eligibility set education_level='undergraduate' where academic_year is not null;
alter table public.opportunity_eligibility add constraint opportunity_eligibility_year_level_pair
  check ((academic_year is null and education_level is null) or (academic_year is not null and education_level is not null));
alter table public.opportunity_eligibility drop constraint if exists opportunity_eligibility_group_id_college_id_branch_id_acade_key;
alter table public.opportunity_eligibility add constraint opportunity_eligibility_value_unique
  unique nulls not distinct (group_id,college_id,branch_id,academic_year,education_level,country_code,state);
grant insert (group_id, opportunity_id, college_id, branch_id, academic_year, education_level, country_code, state)
  on public.opportunity_eligibility to authenticated;

create or replace function private.guard_eligibility_value()
returns trigger language plpgsql set search_path = ''
as $$ declare v_criterion public.eligibility_criterion;
begin
  select criterion into v_criterion from public.opportunity_eligibility_groups where id=new.group_id and opportunity_id=new.opportunity_id;
  if not found or v_criterion='custom' then raise exception 'custom eligibility uses its description and has no structured values'; end if;
  if (v_criterion='college' and (new.college_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state)<>1 or new.education_level is not null))
     or (v_criterion='branch' and (new.branch_id is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state)<>1 or new.education_level is not null))
     or (v_criterion='academic_year' and (new.academic_year is null or new.education_level is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state)<>1))
     or (v_criterion='country' and (new.country_code is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state)<>1 or new.education_level is not null))
     or (v_criterion='state' and (new.state is null or num_nonnulls(new.college_id,new.branch_id,new.academic_year,new.country_code,new.state)<>1 or new.education_level is not null)) then
    raise exception 'eligibility value must match its criterion type';
  end if;
  return new;
end; $$;

create or replace function private.is_student_eligible_for_opportunity(p_opportunity_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.opportunities o where o.id=p_opportunity_id and (
      o.eligibility_mode='unrestricted'
      or (o.eligibility_mode='restricted'
        and exists(select 1 from public.student_profiles sp where sp.user_id=(select auth.uid()))
        and not exists(
          select 1 from public.opportunity_eligibility_groups g
          join public.student_profiles sp on sp.user_id=(select auth.uid())
          left join public.colleges c on c.id=sp.verified_college_id
          where g.opportunity_id=o.id and g.criterion<>'custom' and (
            (g.operator='include' and not exists(select 1 from public.opportunity_eligibility e where e.group_id=g.id and (
              (g.criterion='college' and e.college_id=sp.verified_college_id)
              or (g.criterion='branch' and e.branch_id=sp.verified_branch_id)
              or (g.criterion='academic_year' and e.academic_year=sp.verified_academic_year and e.education_level=sp.verified_education_level)
              or (g.criterion='country' and e.country_code=c.country_code)
              or (g.criterion='state' and e.state=c.state))))
            or (g.operator='exclude' and exists(select 1 from public.opportunity_eligibility e where e.group_id=g.id and (
              (g.criterion='college' and e.college_id=sp.verified_college_id)
              or (g.criterion='branch' and e.branch_id=sp.verified_branch_id)
              or (g.criterion='academic_year' and e.academic_year=sp.verified_academic_year and e.education_level=sp.verified_education_level)
              or (g.criterion='country' and e.country_code=c.country_code)
              or (g.criterion='state' and e.state=c.state))))
          )
        )
      )
    )
  );
$$;

drop function if exists public.search_colleges(text,integer,integer);
create function public.search_colleges(p_query text,p_limit integer default 12,p_offset integer default 0)
returns table(id uuid,name text,city text,district text,state text,institution_type text,ownership_type text,aishe_code text,relevance real,source_location_label text,provenance_status text)
language sql stable set search_path = ''
as $$
  with q as (select lower(btrim(coalesce(p_query,''))) normalized), ranked as (
    select c.id,c.name,c.city,c.district,c.state,c.institution_type,c.ownership_type,c.aishe_code,c.source_location_label,c.provenance_status,
      greatest(case when lower(c.name)=q.normalized then 100.0 else 0 end,
        case when lower(c.name) like q.normalized||'%' then 90.0 else 0 end,
        case when lower(coalesce(c.city,''))=q.normalized then 96.0 else 0 end,
        case when lower(coalesce(c.district,''))=q.normalized then 94.0 else 0 end,
        case when lower(coalesce(c.state,''))=q.normalized then 92.0 else 0 end,
        case when lower(c.name) like '%'||q.normalized||'%' then 80.0 else 0 end,
        case when lower(coalesce(c.city,'')) like '%'||q.normalized||'%' then 91.0 else 0 end,
        case when lower(coalesce(c.district,'')) like '%'||q.normalized||'%' then 89.0 else 0 end,
        case when lower(coalesce(c.state,'')) like '%'||q.normalized||'%' then 87.0 else 0 end,
        case when lower(coalesce(c.source_location_label,'')) like '%'||q.normalized||'%' then 60.0 else 0 end,
        case when lower(coalesce(c.source_parent_location_label,'')) like '%'||q.normalized||'%' then 58.0 else 0 end,
        coalesce((select max(case when lower(a.alias)=q.normalized then 98.0 when lower(a.alias) like q.normalized||'%' then 92.0 when lower(a.alias) like '%'||q.normalized||'%' then 86.0 else extensions.similarity(q.normalized,lower(a.alias))*60.0 end) from public.college_aliases a where a.college_id=c.id),0.0),
        extensions.similarity(q.normalized,lower(c.name))*60.0)::real rank_score
    from public.colleges c cross join q where c.is_active and char_length(q.normalized) between 2 and 80 and (
      lower(c.name) like '%'||q.normalized||'%' or lower(c.name) operator(extensions.%) q.normalized
      or lower(coalesce(c.city,'')) like '%'||q.normalized||'%' or lower(coalesce(c.district,'')) like '%'||q.normalized||'%'
      or lower(coalesce(c.state,'')) like '%'||q.normalized||'%' or lower(coalesce(c.source_location_label,'')) like '%'||q.normalized||'%'
      or lower(coalesce(c.source_parent_location_label,'')) like '%'||q.normalized||'%'
      or exists(select 1 from public.college_aliases a where a.college_id=c.id and (lower(a.alias) like '%'||q.normalized||'%' or lower(a.alias) operator(extensions.%) q.normalized))
    )
  ) select r.id,r.name,r.city,r.district,r.state,r.institution_type,r.ownership_type,r.aishe_code,r.rank_score,r.source_location_label,r.provenance_status
  from ranked r order by r.rank_score desc,r.name limit greatest(1,least(coalesce(p_limit,12),20)) offset greatest(0,least(coalesce(p_offset,0),1000));
$$;
revoke all on function public.search_colleges(text,integer,integer) from public,anon;
grant execute on function public.search_colleges(text,integer,integer) to authenticated;

create function public.search_academic_courses(p_query text,p_streams_only boolean default false)
returns table(id uuid,code text,name text,education_level public.academic_education_level,course_kind text,discipline text,minimum_duration_years smallint,typical_duration_years smallint,maximum_duration_years smallint,requires_specialisation boolean)
language sql stable set search_path = ''
as $$
  with q as (select lower(btrim(coalesce(p_query,''))) normalized)
  select c.id,c.code,c.name,c.education_level,c.course_kind,c.discipline,c.minimum_duration_years,c.typical_duration_years,c.maximum_duration_years,c.requires_specialisation
  from public.academic_courses c cross join q
  where c.is_active and char_length(q.normalized) between 1 and 80
    and ((p_streams_only and c.course_kind='higher_secondary_stream') or (not p_streams_only and c.course_kind<>'higher_secondary_stream'))
    and (lower(c.name) like '%'||q.normalized||'%' or lower(c.code) like '%'||q.normalized||'%'
      or exists(select 1 from unnest(c.aliases) a where lower(a) like '%'||q.normalized||'%')
      or lower(c.name) operator(extensions.%) q.normalized)
  order by case when lower(c.name)=q.normalized or lower(c.code)=q.normalized then 0 else 1 end,
    greatest(extensions.similarity(q.normalized,lower(c.name)),coalesce((select max(extensions.similarity(q.normalized,lower(a))) from unnest(c.aliases) a),0)) desc,c.name
  limit 25;
$$;
revoke all on function public.search_academic_courses(text,boolean) from public,anon;
grant execute on function public.search_academic_courses(text,boolean) to authenticated;

create function public.search_course_specialisations(p_query text,p_course_id uuid)
returns table(id uuid,course_id uuid,name text,discipline text,is_general boolean)
language sql stable set search_path = ''
as $$
  with q as (select lower(btrim(coalesce(p_query,''))) normalized)
  select b.id,b.course_id,b.name,b.discipline,true
  from public.academic_branches b cross join q
  where b.course_id=p_course_id and b.college_id is null and b.is_active and char_length(q.normalized) between 1 and 80
    and (lower(b.name) like '%'||q.normalized||'%' or lower(b.name) operator(extensions.%) q.normalized)
  order by case when lower(b.name)=q.normalized then 0 else 1 end,extensions.similarity(q.normalized,lower(b.name)) desc,b.name limit 25;
$$;
revoke all on function public.search_course_specialisations(text,uuid) from public,anon;
grant execute on function public.search_course_specialisations(text,uuid) to authenticated;

create or replace function private.persist_student_onboarding_v2(
  p_display_name text,p_college_id uuid,p_course_id uuid,p_branch_id uuid,p_academic_year smallint,p_graduation_year smallint,
  p_programme_duration_years smallint,p_custom_course_name text,p_custom_specialisation_name text,
  p_custom_institution_name text,p_custom_institution_type text,p_custom_institution_state text,p_custom_institution_city text,p_custom_institution_website text,
  p_interest_ids uuid[],p_adult_pilot_attested boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid:=(select auth.uid()); v_course public.academic_courses%rowtype; v_profile public.student_profiles%rowtype; v_branch_id uuid;
  v_existing boolean; v_active_approval boolean:=false; v_academic_change boolean:=false; v_interests uuid[]:=coalesce(p_interest_ids,array[]::uuid[]);
  v_custom_type text:=nullif(btrim(p_custom_institution_type),''); v_custom_name text:=nullif(btrim(p_custom_institution_name),'');
begin
  if v_user_id is null or not private.has_role('student') then raise exception 'student account required' using errcode='42501'; end if;
  select * into v_profile from public.student_profiles where user_id=v_user_id for update;
  v_existing:=found;
  if p_display_name is null or char_length(btrim(p_display_name)) not between 2 and 100
    or p_course_id is null or p_graduation_year is null
    or p_graduation_year < extract(year from statement_timestamp())::integer
    or p_graduation_year > extract(year from statement_timestamp())::integer+8
    or (p_academic_year is not null and p_academic_year not between 1 and 8)
    or (p_programme_duration_years is not null and p_programme_duration_years not between 1 and 8)
    or cardinality(v_interests)>12 or array_position(v_interests,null) is not null
    or cardinality(v_interests)<>(select count(distinct i) from unnest(v_interests) as i)
    or ((p_college_id is null) = (v_custom_name is null)) then raise exception 'onboarding details are invalid'; end if;
  if p_college_id is not null then
    if not exists(select 1 from public.colleges c where c.id=p_college_id and c.is_active) then raise exception 'select an active institution'; end if;
    if v_custom_type is not null or p_custom_institution_state is not null or p_custom_institution_city is not null or p_custom_institution_website is not null then raise exception 'choose a listed or custom institution'; end if;
  else
    if v_custom_type is null or v_custom_type not in ('school','junior_college','college','university','institute','other')
      or p_custom_institution_state is null or p_custom_institution_city is null
      or not exists(select 1 from public.indian_states s where s.name=p_custom_institution_state)
      or char_length(btrim(p_custom_institution_city)) not between 2 and 100
      or (p_custom_institution_website is not null and p_custom_institution_website !~ '^https://[^[:space:]]+$') then raise exception 'custom institution details are invalid'; end if;
  end if;
  select * into v_course from public.academic_courses where id=p_course_id and is_active;
  if not found then raise exception 'selected course is unavailable'; end if;
  v_branch_id:=p_branch_id;
  if v_branch_id is null then
    select b.id into v_branch_id from public.student_profiles sp join public.academic_branches b on b.id=sp.branch_id
    where sp.user_id=v_user_id and b.course_id=p_course_id and b.is_course_legacy_alias;
  end if;
  if (v_course.course_kind='higher_secondary_stream' and (p_academic_year is null or p_academic_year not between 1 and 2))
    or (v_course.course_kind<>'higher_secondary_stream' and (
      (p_academic_year>4 and not (v_existing and v_profile.academic_year=p_academic_year and v_profile.education_level=v_course.education_level
        and (v_profile.course_id is null or v_profile.course_id=p_course_id or coalesce(p_programme_duration_years,v_course.maximum_duration_years,0)>4)))
      or (p_academic_year is null and coalesce(v_course.maximum_duration_years,5)<=4)
    )) then raise exception 'current class or academic year is invalid'; end if;
  if v_course.code in ('other-course','stream-other') and (p_custom_course_name is null or char_length(btrim(p_custom_course_name)) not between 2 and 160) then raise exception 'enter the custom course or stream name'; end if;
  if v_course.code not in ('other-course','stream-other') and p_custom_course_name is not null then raise exception 'custom course text requires the Other option'; end if;
  if v_course.requires_specialisation then
    if v_branch_id is null or not exists(select 1 from public.academic_branches b where b.id=v_branch_id and b.course_id=p_course_id and b.college_id is null and b.is_active and not b.is_course_legacy_alias) then raise exception 'select a specialisation for this course'; end if;
    if exists(select 1 from public.academic_branches b where b.id=v_branch_id and lower(b.name)='other' and not b.is_course_legacy_alias) then
      if p_custom_specialisation_name is null or char_length(btrim(p_custom_specialisation_name)) not between 2 and 160 then raise exception 'enter the custom specialisation'; end if;
    elsif p_custom_specialisation_name is not null then raise exception 'custom specialisation text requires Other'; end if;
  elsif v_branch_id is not null and not exists(select 1 from public.academic_branches b where b.id=v_branch_id and b.is_course_legacy_alias) or p_custom_specialisation_name is not null then raise exception 'this course does not use a specialisation'; end if;
  if p_programme_duration_years is not null and v_course.minimum_duration_years is not null
    and p_programme_duration_years not between v_course.minimum_duration_years and v_course.maximum_duration_years then raise exception 'programme duration is outside the course range'; end if;
  if cardinality(v_interests)>0 and (select count(*) from public.interests i where i.id=any(v_interests) and i.is_active)<>cardinality(v_interests) then raise exception 'one or more interests are unavailable'; end if;
  insert into public.profiles(user_id,display_name) values(v_user_id,btrim(p_display_name)) on conflict(user_id) do update set display_name=excluded.display_name;
  select exists(select 1 from public.student_verifications v where v.user_id=v_user_id and v.status='approved' and v.expires_at>statement_timestamp()) into v_active_approval;
  if v_existing then
    v_academic_change:=v_profile.college_id is distinct from p_college_id or v_profile.custom_institution_name is distinct from v_custom_name
      or v_profile.custom_institution_type is distinct from v_custom_type or v_profile.custom_institution_state is distinct from p_custom_institution_state
      or v_profile.custom_institution_city is distinct from nullif(btrim(p_custom_institution_city),'') or v_profile.custom_institution_website is distinct from nullif(btrim(p_custom_institution_website),'')
      or v_profile.course_id is distinct from p_course_id or v_profile.branch_id is distinct from v_branch_id
      or v_profile.academic_year is distinct from p_academic_year or v_profile.graduation_year is distinct from p_graduation_year
      or v_profile.programme_duration_years is distinct from p_programme_duration_years
      or v_profile.custom_course_name is distinct from nullif(btrim(p_custom_course_name),'')
      or v_profile.custom_specialisation_name is distinct from nullif(btrim(p_custom_specialisation_name),'');
    update public.student_profiles set college_id=p_college_id,branch_id=v_branch_id,academic_year=p_academic_year,graduation_year=p_graduation_year,
      education_level=v_course.education_level,course_id=p_course_id,programme_duration_years=p_programme_duration_years,
      custom_course_name=nullif(btrim(p_custom_course_name),''),custom_specialisation_name=nullif(btrim(p_custom_specialisation_name),''),
      custom_institution_name=v_custom_name,custom_institution_type=v_custom_type,custom_institution_state=nullif(btrim(p_custom_institution_state),''),
      custom_institution_city=nullif(btrim(p_custom_institution_city),''),custom_institution_website=nullif(btrim(p_custom_institution_website),''),
      adult_pilot_attested_at=case when p_adult_pilot_attested then coalesce(adult_pilot_attested_at,statement_timestamp()) else adult_pilot_attested_at end,
      adult_pilot_policy_version=case when p_adult_pilot_attested then 'adult-only-pilot-v1' else adult_pilot_policy_version end,
      academic_reverification_required_at=case when v_active_approval and v_academic_change then coalesce(academic_reverification_required_at,statement_timestamp()) else academic_reverification_required_at end,
      updated_at=statement_timestamp() where user_id=v_user_id;
  else
    insert into public.student_profiles(user_id,college_id,branch_id,academic_year,graduation_year,education_level,course_id,programme_duration_years,
      custom_course_name,custom_specialisation_name,custom_institution_name,custom_institution_type,custom_institution_state,custom_institution_city,custom_institution_website,
      adult_pilot_attested_at,adult_pilot_policy_version)
    values(v_user_id,p_college_id,v_branch_id,p_academic_year,p_graduation_year,v_course.education_level,p_course_id,p_programme_duration_years,
      nullif(btrim(p_custom_course_name),''),nullif(btrim(p_custom_specialisation_name),''),v_custom_name,v_custom_type,
      nullif(btrim(p_custom_institution_state),''),nullif(btrim(p_custom_institution_city),''),nullif(btrim(p_custom_institution_website),''),
      case when p_adult_pilot_attested then statement_timestamp() else null end,
      case when p_adult_pilot_attested then 'adult-only-pilot-v1' else null end);
  end if;
  if v_active_approval and v_academic_change then
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(v_user_id,'student.academic_reverification_required','student_profile',v_user_id,'{"source":"student_onboarding_v2"}'::jsonb);
  end if;
  delete from public.student_interests where user_id=v_user_id;
  insert into public.student_interests(user_id,interest_id) select v_user_id,i from unnest(v_interests) as i;
end; $$;
revoke all on function private.persist_student_onboarding_v2(text,uuid,uuid,uuid,smallint,smallint,smallint,text,text,text,text,text,text,text,uuid[],boolean) from public,anon,authenticated;

create function public.save_student_onboarding_v2(
  p_display_name text,p_college_id uuid,p_course_id uuid,p_branch_id uuid,p_academic_year smallint,p_graduation_year smallint,
  p_programme_duration_years smallint,p_custom_course_name text,p_custom_specialisation_name text,
  p_custom_institution_name text,p_custom_institution_type text,p_custom_institution_state text,p_custom_institution_city text,p_custom_institution_website text,
  p_interest_ids uuid[],p_adult_pilot_attested boolean
)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if p_adult_pilot_attested is distinct from true then raise exception 'pilot acknowledgement is required'; end if;
  perform private.persist_student_onboarding_v2(p_display_name,p_college_id,p_course_id,p_branch_id,p_academic_year,p_graduation_year,p_programme_duration_years,
    p_custom_course_name,p_custom_specialisation_name,p_custom_institution_name,p_custom_institution_type,p_custom_institution_state,p_custom_institution_city,p_custom_institution_website,p_interest_ids,true);
end; $$;
revoke all on function public.save_student_onboarding_v2(text,uuid,uuid,uuid,smallint,smallint,smallint,text,text,text,text,text,text,text,uuid[],boolean) from public,anon;
grant execute on function public.save_student_onboarding_v2(text,uuid,uuid,uuid,smallint,smallint,smallint,text,text,text,text,text,text,text,uuid[],boolean) to authenticated;

create function public.save_student_onboarding_draft_v2(
  p_display_name text,p_college_id uuid,p_course_id uuid,p_branch_id uuid,p_academic_year smallint,p_graduation_year smallint,
  p_programme_duration_years smallint,p_custom_course_name text,p_custom_specialisation_name text,
  p_custom_institution_name text,p_custom_institution_type text,p_custom_institution_state text,p_custom_institution_city text,p_custom_institution_website text,
  p_interest_ids uuid[] default array[]::uuid[]
)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform private.persist_student_onboarding_v2(p_display_name,p_college_id,p_course_id,p_branch_id,p_academic_year,p_graduation_year,p_programme_duration_years,
    p_custom_course_name,p_custom_specialisation_name,p_custom_institution_name,p_custom_institution_type,p_custom_institution_state,p_custom_institution_city,p_custom_institution_website,p_interest_ids,false);
end; $$;
revoke all on function public.save_student_onboarding_draft_v2(text,uuid,uuid,uuid,smallint,smallint,smallint,text,text,text,text,text,text,text,uuid[]) from public,anon;
grant execute on function public.save_student_onboarding_draft_v2(text,uuid,uuid,uuid,smallint,smallint,smallint,text,text,text,text,text,text,text,uuid[]) to authenticated;

create or replace function public.reserve_student_verification_upload(p_user_id uuid,p_upload_token uuid,p_object_path text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_status public.verification_status; v_old_path text; v_expires_at timestamptz; v_reverify timestamptz;
  v_token uuid; v_started timestamptz; v_reserved_path text;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'trusted upload service required' using errcode='42501'; end if;
  if p_object_path !~ ('^'||p_user_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$') then raise exception 'invalid verification object path'; end if;
  select v.status,v.document_path,v.expires_at,v.submission_token,v.submission_started_at,v.submission_object_path,sp.academic_reverification_required_at
    into v_status,v_old_path,v_expires_at,v_token,v_started,v_reserved_path,v_reverify
  from public.student_verifications v join public.student_profiles sp on sp.user_id=v.user_id
  where v.user_id=p_user_id and exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role='student')
    and (sp.college_id is not null or (sp.custom_institution_name is not null and sp.custom_institution_type is not null
      and sp.custom_institution_state is not null and sp.custom_institution_city is not null))
    and (sp.course_id is not null or sp.branch_id is not null) and sp.graduation_year is not null
    and sp.adult_pilot_attested_at is not null and sp.adult_pilot_policy_version='adult-only-pilot-v1'
  for update of v;
  if not found then raise exception 'student onboarding is incomplete'; end if;
  if v_old_path is not null and private.verification_cleanup_in_progress('student',p_user_id,v_old_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  if v_token is not null and v_started>statement_timestamp()-interval '10 minutes' then raise exception 'another verification upload is in progress' using errcode='55P03'; end if;
  if v_token is not null and v_reserved_path is not null then perform private.enqueue_verification_document_cleanup('student',p_user_id,v_reserved_path,statement_timestamp()); end if;
  if not (v_status in ('not_submitted','rejected','expired') or (v_status='approved' and (v_reverify is not null or v_expires_at<=statement_timestamp()))) then
    raise exception 'verification cannot be replaced in its current state';
  end if;
  update public.student_verifications set submission_token=p_upload_token,submission_started_at=statement_timestamp(),
    submission_object_path=p_object_path,updated_at=statement_timestamp() where user_id=p_user_id;
  return v_old_path;
end; $$;
revoke all on function public.reserve_student_verification_upload(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_student_verification_upload(uuid,uuid,text) to service_role;

create or replace function public.review_student_verification(
  p_user_id uuid,p_decision public.verification_status,p_expires_at timestamptz default null,p_reason_code text default null
)
returns void language plpgsql security definer set search_path = ''
as $$ declare v_status public.verification_status; v_document_path text;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision='approved' and (p_expires_at is null or p_expires_at<=statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status,document_path into v_status,v_document_path from public.student_verifications where user_id=p_user_id for update;
  if not found or v_status<>'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('student',p_user_id,v_document_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  if p_decision='approved' then
    update public.student_profiles set verified_college_id=college_id,verified_branch_id=branch_id,
      verified_academic_year=academic_year,verified_graduation_year=graduation_year,verified_education_level=education_level,
      verified_course_id=course_id,verified_custom_course_name=custom_course_name,
      verified_custom_specialisation_name=custom_specialisation_name,verified_programme_duration_years=programme_duration_years,
      academic_reverification_required_at=null,updated_at=statement_timestamp()
    where user_id=p_user_id and college_id is not null and adult_pilot_attested_at is not null and adult_pilot_policy_version='adult-only-pilot-v1';
    if not found then raise exception 'student onboarding and adult pilot acknowledgement are required before approval'; end if;
  end if;
  update public.student_verifications set status=p_decision,reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),
    expires_at=case when p_decision='approved' then p_expires_at else null end,
    rejection_reason_code=case when p_decision='rejected' then p_reason_code else null end,
    retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),
    updated_at=statement_timestamp() where user_id=p_user_id;
end; $$;
revoke all on function public.review_student_verification(uuid,public.verification_status,timestamptz,text) from public,anon;
grant execute on function public.review_student_verification(uuid,public.verification_status,timestamptz,text) to authenticated;

create function public.review_student_verification_v2(
  p_user_id uuid,p_decision public.verification_status,p_expires_at timestamptz default null,p_reason_code text default null,
  p_canonical_college_id uuid default null,p_create_institution boolean default false,p_source_url text default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_status public.verification_status; v_document_path text; v_profile public.student_profiles%rowtype; v_college_id uuid;
begin
  if not private.can_review() then raise exception 'reviewer permission required' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') or (p_decision='approved' and (p_expires_at is null or p_expires_at<=statement_timestamp())) then raise exception 'review decision or expiry is invalid'; end if;
  select status,document_path into v_status,v_document_path from public.student_verifications where user_id=p_user_id for update;
  if not found or v_status<>'pending_review' then raise exception 'verification is not pending review'; end if;
  if private.verification_cleanup_in_progress('student',p_user_id,v_document_path) then raise exception 'verification document cleanup is in progress' using errcode='55P03'; end if;
  select * into v_profile from public.student_profiles where user_id=p_user_id for update;
  if p_decision='approved' then
    if v_profile.user_id is null or v_profile.adult_pilot_attested_at is null or v_profile.adult_pilot_policy_version<>'adult-only-pilot-v1'
      or v_profile.course_id is null or v_profile.graduation_year is null then raise exception 'complete student onboarding is required before approval'; end if;
    v_college_id:=coalesce(p_canonical_college_id,v_profile.college_id);
    if p_create_institution then
      if p_canonical_college_id is not null or v_profile.custom_institution_name is null or p_source_url is null or p_source_url !~ '^https://[^[:space:]]+$' then raise exception 'a custom institution and reviewer source are required'; end if;
      select id into v_college_id from public.colleges where is_active and lower(btrim(name))=lower(btrim(v_profile.custom_institution_name))
        and lower(btrim(coalesce(city,'')))=lower(btrim(v_profile.custom_institution_city)) and lower(btrim(coalesce(state,'')))=lower(btrim(v_profile.custom_institution_state)) limit 1;
      if v_college_id is null then
        insert into public.colleges(name,country_code,state,city,institution_type,source_system,source_institution_id,source_name,source_references,source_checked_at,source_license_status,provenance_status)
        values(v_profile.custom_institution_name,'IN',v_profile.custom_institution_state,v_profile.custom_institution_city,
          case when v_profile.custom_institution_type in ('school','junior_college','college','university','institute') then v_profile.custom_institution_type else 'other' end,
          'reviewer_sourced','review:'||gen_random_uuid()::text,'Reviewer sourced public reference',array[p_source_url],current_date,'unknown','reviewer_verified') returning id into v_college_id;
      end if;
    end if;
    if v_college_id is null or not exists(select 1 from public.colleges c where c.id=v_college_id and c.is_active) then raise exception 'reviewer must associate the claim with an active institution'; end if;
    update public.student_profiles set college_id=v_college_id,verified_college_id=v_college_id,
      verified_branch_id=case when custom_specialisation_name is not null then null else branch_id end,
      verified_academic_year=academic_year,verified_graduation_year=graduation_year,verified_education_level=education_level,
      verified_course_id=course_id,verified_custom_course_name=custom_course_name,verified_custom_specialisation_name=custom_specialisation_name,
      verified_programme_duration_years=programme_duration_years,academic_reverification_required_at=null,updated_at=statement_timestamp()
      where user_id=p_user_id;
  end if;
  update public.student_verifications set status=p_decision,reviewed_at=statement_timestamp(),reviewed_by=(select auth.uid()),
    expires_at=case when p_decision='approved' then p_expires_at else null end,
    rejection_reason_code=case when p_decision='rejected' then p_reason_code else null end,
    retention_delete_at=statement_timestamp()+pg_catalog.make_interval(days=>private.verification_retention_days(true)),updated_at=statement_timestamp()
    where user_id=p_user_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values((select auth.uid()),'verification.student_claim_reviewed','student_profile',p_user_id,
    jsonb_build_object('decision',p_decision,'canonical_college_id',case when p_decision='approved' then v_college_id else null end,'created_institution',p_decision='approved' and p_create_institution));
end; $$;
revoke all on function public.review_student_verification_v2(uuid,public.verification_status,timestamptz,text,uuid,boolean,text) from public,anon;
grant execute on function public.review_student_verification_v2(uuid,public.verification_status,timestamptz,text,uuid,boolean,text) to authenticated;

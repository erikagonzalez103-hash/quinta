-- ===========================================================================
--  Entity Building is Lupe's class now (Erika, 22 Dec 2026). Erika teaches
--  Get Certified and the three modules, and nothing else.
--  Run this ONCE in the Supabase SQL editor. Safe to run twice.
--
--  The website already names Guadalupe Barraza. What is left is the portal's
--  own list of who teaches what, faculty.classes, which fills the "Teaching"
--  line and the class menu on the scheduling page:
--
--  1. Erika's list drops "Entity Set-up".
--  2. Lupe's list gains "Entity Building", only if it isn't there already.
--
--  Past class dates and bookings are left exactly as they were.
-- ===========================================================================

update public.faculty
   set classes = array(select c from unnest(classes) as c where c !~* '^entity')
 where display_name ilike 'erika%'
   and exists (select 1 from unnest(classes) as c where c ~* '^entity');

update public.faculty
   set classes = array_append(coalesce(classes, '{}'), 'Entity Building')
 where (lower(email) = 'lupe@gbarrazacpa.com' or display_name ilike '%barraza%')
   and not exists (select 1 from unnest(classes) as c where c ~* '^entity');

-- Check: Erika shows Get Certified and Modules 1 to 3; Lupe shows Entity Building.
select display_name, array_to_string(classes, ' | ') as teaches
  from public.faculty
 where display_name ilike 'erika%'
    or lower(email) = 'lupe@gbarrazacpa.com'
    or display_name ilike '%barraza%';

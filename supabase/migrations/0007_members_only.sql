-- Every policy trusted any signed-in account. Narrow them to the two people who
-- have a profile, so a stray sign-up can never read or change anything.
create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid()) $$;

do $$
declare
  p record;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects' and policyname like 'storage_authenticated_%'))
      and coalesce(qual, '') || coalesce(with_check, '') not like '%is_member%'
  loop
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if p.qual is not null then stmt := stmt || ' using ((' || p.qual || ') and public.is_member())'; end if;
    if p.with_check is not null then stmt := stmt || ' with check ((' || p.with_check || ') and public.is_member())'; end if;
    execute stmt;
  end loop;
end $$;

-- These run with elevated rights and were callable without signing in.
revoke execute on function public.log_activity(text, text, text, uuid, jsonb) from public, anon;
revoke execute on function public.touch_presence(boolean) from public, anon;
grant execute on function public.log_activity(text, text, text, uuid, jsonb) to authenticated;
grant execute on function public.touch_presence(boolean) to authenticated;

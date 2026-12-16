-- Step 2 of setup: make yourself the first admin.
-- Run this AFTER inviting yourself (Authentication -> Users -> Add user -> Send invitation).
-- If you sign in with a different email, change it below before running.
update public.team_members
   set role = 'admin', full_name = coalesce(full_name, 'Aaron Ganz')
 where lower(email) = lower('aaron.ganz@vorixs.com');

-- Should show your email with role admin. If it returns no rows, the invitation has not been sent yet.
select email, role, active from public.team_members order by created_at;

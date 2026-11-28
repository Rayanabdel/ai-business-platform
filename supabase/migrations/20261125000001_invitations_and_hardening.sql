-- Applied to the live project on 2026-11-25. Additive/hardening only.
create policy "Creators can view businesses they created"
  on public.businesses for select to authenticated
  using (created_by = (select auth.uid()));

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke execute on function public.is_business_member(uuid) from public, anon;
revoke execute on function public.is_business_owner(uuid) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

create policy "Inviters can view invitations"
  on public.business_invitations for select to authenticated
  using (public.has_business_permission(business_id, 'members.invite'));

create or replace function public.create_business_invitation(
  target_business_id uuid, invitee_email text, target_role_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare clean_email text := lower(btrim(invitee_email)); raw_token text; perm text;
begin
  if (select auth.uid()) is null then raise exception 'Not signed in'; end if;
  if not public.has_business_permission(target_business_id, 'members.invite') then
    raise exception 'You cannot invite members'; end if;
  if clean_email is null or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email address'; end if;
  if not exists (select 1 from public.business_roles r
                 where r.id = target_role_id and r.business_id = target_business_id and r.name <> 'Owner') then
    raise exception 'Invalid role for this business'; end if;
  for perm in select rp.permission_key from public.role_permissions rp
              where rp.role_id = target_role_id and rp.business_id = target_business_id loop
    if not public.has_business_permission(target_business_id, perm) then
      raise exception 'You cannot invite someone with permissions you do not possess'; end if;
  end loop;
  if exists (select 1 from public.business_memberships m join auth.users u on u.id = m.user_id
             where m.business_id = target_business_id and lower(u.email) = clean_email) then
    raise exception 'This person is already a member'; end if;
  update public.business_invitations set status = 'expired'
   where business_id = target_business_id and email = clean_email and status = 'pending' and expires_at < now();
  raw_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.business_invitations (business_id, email, role_id, token_hash, invited_by, expires_at)
  values (target_business_id, clean_email, target_role_id,
          encode(sha256(convert_to(raw_token, 'utf8')), 'hex'), (select auth.uid()), now() + interval '7 days');
  return raw_token;
end $$;

create or replace function public.accept_business_invitation(invite_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.business_invitations%rowtype; uid uuid := (select auth.uid()); caller_email text; mem_id uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select lower(email) into caller_email from auth.users where id = uid and email_confirmed_at is not null;
  select * into inv from public.business_invitations
   where token_hash = encode(sha256(convert_to(invite_token, 'utf8')), 'hex') for update;
  if not found or inv.status <> 'pending' or inv.expires_at < now()
     or caller_email is null or inv.email <> caller_email then
    raise exception 'Invitation is invalid or expired'; end if;
  insert into public.business_memberships (business_id, user_id, role)
  values (inv.business_id, uid, 'employee') on conflict (business_id, user_id) do nothing;
  select id into mem_id from public.business_memberships where business_id = inv.business_id and user_id = uid;
  insert into public.membership_roles (membership_id, business_id, role_id)
  values (mem_id, inv.business_id, inv.role_id) on conflict do nothing;
  update public.business_invitations set status = 'accepted', accepted_by = uid, accepted_at = now() where id = inv.id;
  return inv.business_id;
end $$;

create or replace function public.revoke_business_invitation(target_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare bid uuid;
begin
  select business_id into bid from public.business_invitations where id = target_invitation_id;
  if bid is null or not public.has_business_permission(bid, 'members.manage') then
    raise exception 'You cannot revoke this invitation'; end if;
  update public.business_invitations set status = 'revoked' where id = target_invitation_id and status = 'pending';
end $$;

revoke execute on function public.create_business_invitation(uuid, text, uuid) from public, anon;
revoke execute on function public.accept_business_invitation(text) from public, anon;
revoke execute on function public.revoke_business_invitation(uuid) from public, anon;
grant execute on function public.create_business_invitation(uuid, text, uuid) to authenticated;
grant execute on function public.accept_business_invitation(text) to authenticated;
grant execute on function public.revoke_business_invitation(uuid) to authenticated;

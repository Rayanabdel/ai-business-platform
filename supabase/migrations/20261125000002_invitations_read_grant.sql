grant select (id, business_id, email, role_id, invited_by, accepted_by, status, expires_at, accepted_at, created_at)
  on public.business_invitations to authenticated;

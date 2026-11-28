# Backend audit (2026-11-25)
Existing, verified: 7 tables with RLS, 9 policies, 9 functions (all search_path locked), triggers that make
the creator an owner and seed 6 default roles, 22 permission keys.
Not captured as migrations: the original tables/functions (created by hand). Export a baseline with the Supabase CLI later.
Changes applied today: creator-read policy (fixes insert...returning), grant hardening, invitation functions,
invitation read policy with token_hash hidden. All tested in rolled-back transactions.
Open items: two overlapping role systems (memberships.role vs roles tables); customers, feedback,
campaigns, plans, AI results, admin still to build.

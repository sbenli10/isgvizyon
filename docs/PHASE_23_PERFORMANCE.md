# Phase 2.3 — pagination, data integrity, and query performance

This migration is pending owner approval. It is not applied to the live database by this change.

SQL file: `supabase/migrations/20261226120000_phase23_performance_and_indexes.sql`

## Advisor snapshot

Live exports from 2026-12-24:

- Warnings: 368
  - `auth_rls_initplan`: 253
  - `multiple_permissive_policies`: 90
  - `duplicate_index`: 25
- Info: 525
  - `unused_index`: 368
  - `unindexed_foreign_keys`: 154
  - `no_primary_key`: 3

## What the migration does

1. Drops one index from each exact duplicate pair after confirming the kept index still exists. Primary keys and unique constraints are not dropped. The pair `unique_org_sgk` / `isgkatip_companies_org_id_sgk_no_key` drops `unique_org_sgk` only when it is not a constraint.
2. Creates covering indexes for unindexed foreign keys on ordinary `public` tables. Backup tables are skipped.
3. Rewrites existing public RLS policies in place, wrapping bare `auth.uid()`, `auth.role()`, `auth.jwt()`, and `auth.email()` as `(select ...)`. Commands, roles, and predicates stay the same.

## Intentionally not applied

- `unused_index` (368): advisor usage stats can mark a seasonal or newly created index unused. Dropping them needs a separate owner review.
- `no_primary_key` (3): `v_assessment_id` and `v_company_id` are views. `isgkatip_companies_backup` is a backup table. No rows are dropped and no primary key is invented here.
- `multiple_permissive_policies` (90): merging permissive policies can change access if the predicates are not equivalent. Left for a dedicated security review.

## Application behavior

List screens that previously stopped at a fixed `.limit(...)` now either page on the server with `count: exact` or load every page through `fetchAllRows`. Dropdowns and exports use the full paged fetch so selectors are not truncated.

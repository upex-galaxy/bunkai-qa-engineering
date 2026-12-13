---
id: project
title: 'Project-specific instructions'
load_when: "anything specific to this project: Bunkai TMS under test, its staging auth and roles, the Jira instance and its migrations, this repository's git strategy and docs exception, or its own conventions"
triggers: ['\bbunkai\b', '\bsdet\b', '\bProtectPublic\b', '\btest/[\w<>-]+-suite', '\bupexgalaxy', '\bBK-\d+', '\bapi:login\b', '\bJIRA_TEST_STATUS_FIELD\b', '\bworkspace\b', '\bdocs exception\b', '\bdirect push\b', '\badmin_bypass\b', '\bjitso\b', '\bworker-start\b', '\baccepted_divergences\b']
paths: ['scripts/api-login.project.ts', 'tests/utils/jiraSync.ts']
---

# Project-specific instructions

> Project-owned overlay. The boilerplate delivers this file once and never overwrites it; every other file in this folder is synced from upstream. Write this project's own rules here, one heading per topic, instead of editing `AGENTS.md` or a synced section. Knowledge about the system under test belongs in a project context skill (`<aspect>-context`), not here.

## Project context skills

One row per skill this project authored: the `<aspect>-context` skills `project-context` mode `context-skill` creates, and any other skill the project added. The skill router in `agent-skills-and-mcps.md` is synced, so `bun run up` overwrites a row written there; this file is never overwritten. Add each skill's trigger phrases to `triggers:` above as regex sources too, so the hook routes this file when a prompt names them. `bun run instructions:check` fails a row whose `.agents/skills/<slug>/SKILL.md` does not exist.

| Skill | Trigger | Purpose |
|---|---|---|

## Worker launch (JITSO)

**WORKER LAUNCH = JITSO**: start every conductor or worker session with `jitso launch` from a build in `jitso/builds/` (`jitso build list` shows the launchable ones), never with `orca orchestration worker-start`, `orca agent launch`, `orca terminal create --command <harness>` or a bare `claude`. Preview each launch with `--dry-run` first. Fleet mode takes `--run <run>` and no `--task`: JITSO creates the Orca Task from the brief. The guard `jitso hook guard`, registered in `.claude/settings.json`, denies the direct verbs. This replaces only the launch step of `agent-orchestration`; everything else in that skill still applies. Flags, briefs and the launch card: the `jitso` skill. (binding: `/framework-development` mode `instructions` for any edit)

## Test accounts and execution environment

Owner decisions of 2026-12-02. Values live in `.agents/project.yaml` under `testing.test_accounts` and `testing.execution_env`; this section holds only the rules.

- **Execution env**: tests run against `testing.execution_env` only. While `testing.start_local` is `false`, never start the app on localhost (no `bun dev`, no local server) and skip any "validate on local AND staging" step, including the sdet runbook's local gate. Evidence and Rule #7 checks run against staging.
- **Account addresses**: every test account an agent creates uses an address matching `testing.test_accounts.address_pattern`, and its local part follows `testing.test_accounts.naming`. Mail to it lands in the owner's Resend inbox.
- **Reading the inbox**: use the CLI named by `testing.test_accounts.inbox_cli` (load the `resend-cli` skill first) for confirmation mails, invitations and magic links. Its key is `RESEND_API_KEY`, by name only (Critical Rule #1).
- **Account lifecycle**: agents create the account per role or suite, register it on staging and invite it into workspaces with the role the test needs; they do not wait for the owner for this. Record its address under `.env` names such as `STAGING_VIEWER_EMAIL`.
- **Passwords**: for a synthetic test account it creates, an agent may generate the password straight into `.env` in one shell step (generated and appended without printing), then use it only by name. It never reads, prints, logs or commits a password value. Every other secret is the owner's to type.

## Test documentation: ROI and the regression plan

Owner decisions of 2026-12-02. They apply on top of `test-documentation` and win where the skill says otherwise.

- **Permission tests score ×1.3**: a permission test is one whose assertion is that a role or a read-only state is refused an action. Multiply its ROI by 1.3 before reading the decision band, and write both numbers in the ROI comment (`2.0 x 1.3 (permission) = 2.6`). Verdicts already signed keep their recorded score, and the person still signs every Candidate and Manual.
- **Regression plan description stays short**: the description of the `RTP:` Test Plan holds its purpose, entry rule and standing notes. Test lists, counts per Story and regression flows stay out of it, because membership lives in the Test Plan and in each Test's links.
- **Regression flows go in a comment**: one comment per Story on the `RTP:` Test Plan, naming each flow, its level, its member Test keys and the shared component.

## Git Strategy (this repository)

This project's `git_strategy.strategy` is **`sdet`** (SDET integration-trunk flow, chosen through Strategy Setup; `meta.strategy_source` is `chosen`, so do not re-offer Strategy Setup unless the user asks to change the strategy). `main` holds confirmed tests; each suite spins up an ephemeral `test/<module>-suite` trunk off `main`; tickets branch from the trunk, validate on staging only (`testing.execution_env`; the runbook's local gate does not apply here, see "Test accounts and execution environment"), PR into the trunk (`--no-ff`, never squash), then the trunk syncs with `main` and opens a single final trunk → `main` PR, and is deleted. No long-lived `staging` branch (`git_strategy.branches.integration: null`; do not assume one on `origin`). Full runbook: `.agents/skills/git-flow-master/references/sdet-integration-trunk.md`. (binding: `/git-flow-master`)

<!-- git-flow-master:strategy:sdet -->

Overrides of the generic table in `agent-git.md` (§11) for this repo:

| Branch | Status | Role |
|---|---|---|
| `main` | Always, protected | Production. Holds confirmed tests (protected by rulesets + required checks). Only long-lived branch. |
| `test/<module>-suite` | Ephemeral | Per-suite integration trunk cut off `main`. Every ticket branches FROM the trunk and PRs INTO it. |

**Push policy** (Rule #5): before any direct push to `main`, resolve `git_strategy.policy.direct_push_to_protected` in `.agents/project.yaml`.

### Accepted divergence: declared policy vs enforced ruleset

The intended disagreement between yaml and host is declared in `git_strategy.policy.accepted_divergences` (`.agents/project.yaml`); that entry, not this prose, is what `bun run git:policy verify` reads. The entry's field, enforced value, acceptance date and reason live there, and `bun run git:policy verify` prints it under ACCEPTED.

The ruleset `ProtectPublic` requires a pull request on `main`, so a non-bypass contributor cannot push it directly. Neither side is changed on purpose: the maintainer's admin credential is on the ruleset's bypass list (`policy.admin_bypass`) and pushes `main` directly once the evidence gate passes, and the host rule keeps protecting every non-bypass contributor. A remote line about a bypassed rule violation is expected here and is not an error. The mechanism (what `verify` and `apply` do with an accepted entry) is in `agent-git.md`; the acceptance date and last reconciliation are `meta.policy_verified` and the entry's own record in the yaml.

## 13. PROJECT ASSESSMENT (Phase 1)

> Generated by `/project-discovery` Phase 1. Snapshot of QA-relevant risk posture at onboarding time. Refresh by re-running `/project-discovery` (Phase 1.2). Detail lives in `.context/project-config.md` + `.context/business/`.

**Target under test**: `upex-bunkai-tms` (Bunkai TMS — open-core Test Management System, multi-tenant SaaS + self-host). Stack: Next.js 15 App Router + React 19 + Supabase (Postgres + Auth + RLS) + Tailwind/shadcn + Vercel host.

### Maturity snapshot

| Area | State | Risk |
|---|---|---|
| Test framework in target | None installed (no Vitest / Jest / Playwright deps) | Low — by design; QA stack lives in this framework, not in the target. |
| CI/CD workflow checked-in | Absent (`.github/workflows/` empty) | **Medium** — silent regression risk; deploy presumed Vercel auto-via-Git but no automated test/lint gate before prod. |
| Auth security model | Supabase magic-link + `middleware.ts` session check + hashed access tokens with scopes | Low — baseline OK; verify magic-link expiry + token rotation policy in Phase 3. |
| Authorization | RLS policies in migrations 0001-0005 + RBAC (`viewer/member/admin/owner`) | Low — solid foundation; verify policy coverage matrix during Phase 2 SRS. |
| API contract | OpenAPI generated from Zod (`@asteasolutions/zod-to-openapi`) → `public/openapi.json` + `/api/openapi` + `/api/docs` (Scalar) | Low — strong; framework will consume via `bun run api:sync`. |
| Database governance | Versioned migrations in `supabase/migrations/` (count lives in `business-data-context`); bootstrap RPC + `save_atc` RPC; materialized `modules.path` w/ depth ≤6 cap | Low — sensible schema, depth cap prevents recursion explosions. |
| Test user provisioning | Staging: one working account (`STAGING_USER_*`) that owns one workspace and is admin / viewer in two more (see 13.1). The role-specific `STAGING_{ADMIN,MEMBER,OWNER}_*` accounts exist but do not authenticate. | Medium — RBAC is exercised by switching workspace on one account; no `member` workspace yet. |
| `package.json` ↔ `bun.lock` sync (target) | DESYNC — `package.json` shows boilerplate fingerprint (CLI deps only), lock declares `aicode-starter` workspace with Next/Supabase | **High blocker for local dev** — `bun dev` cannot start; either sync `package.json` to lock or run `bun install --force` after fixing the manifest. |
| Observability | None detected (no Sentry/Datadog/New Relic) | **Medium** — production incidents will be diagnosed via Vercel/Supabase logs only; consider before GA. |
| Production env in `.agents/project.yaml` | Not declared | Low (cosmetic) — `webapp_domain: upexbunkai.vercel.app` implies it; add explicit `production:` block before prod testing. |

### Blockers for QA framework activation

In order of severity:

1. **Sync target `package.json` with `bun.lock`** so `bun install && bun dev` works (otherwise no local environment for `/sprint-testing` or `/test-automation`).
2. **Fix the role accounts** (`STAGING_{ADMIN,MEMBER,OWNER}_*` answer 401) or add a `member` workspace to the working account, so RBAC paths have a member-role login.
3. **Add CI/CD workflow** (or confirm Vercel-only deploy strategy in writing) so `/regression-testing` has a target pipeline.
4. (Optional, post-MVP) Add observability so failed test runs in production surface actionable errors.

### Strengths

- Schema-first design: Zod → OpenAPI → TypeScript types means framework can hydrate strongly-typed API clients from a single source.
- RLS-everywhere security posture reduces likelihood of authorization bugs leaking past unit tests.
- ATC-anchored data model (every ATC links to a US + at least one AC) enforces traceability at the database level — directly compatible with the framework's `[TMS_TOOL]` (Xray) Test/Test Plan/Test Execution hierarchy.
- Hashed access tokens with scope enums enable agentic / CI test consumers without ceding admin privileges.

---

## 13.1 FRAMEWORK ADAPTATION (by `/adapt-framework`)

KATA wired to Bunkai TMS staging. Status: **adapted, smoke-green** (`repo:check` exit 0; api-setup + ui-setup + `@critical` smoke pass on staging).

- **Auth**: hybrid Supabase — cookie session + Bearer PAT (`bk_pat_<prefix>.<secret>`). Signin `POST /api/v1/auth/signin` `{email,password}` → `{user, session, pat}`. Password rule min 8. PATs CANNOT mint PATs (cookie session only → use a browser session). Per-run mint, no auto-refresh.
- **`api:login` is SPLIT in three **: `scripts/api-login.ts` is a thin synced entry, `scripts/lib/api-login-core.ts` is the synced generic CLI (args, `--role`, `--profile`, token storage, `--help`), and **`scripts/api-login.project.ts` is the ONLY file to adapt** — it holds the Bunkai payload + the `pat.token` extraction and is never overwritten by `bun run up`. Never put auth logic back into `scripts/api-login.ts`: it is a synced path and the next sync erases it. Arbiter: `bun test scripts/api-login.test.ts`.
- **Dropped with the split**: `--method=pat` (validate an existing PAT via `GET /me`, no POST) and the signup-fallback on 401 (`POST /auth/signup` then retry signin). When this was written the synced core performed exactly one POST with no hook, so neither flow was expressible in the adapter. The core accepts an optional `authenticate` hook (`scripts/lib/api-login-core.ts`) that replaces that single POST, so both flows are restorable in `scripts/api-login.project.ts` without touching a synced file (not implemented: last-resort hook, see §10; the project stops receiving upstream request-phase fixes once it adopts it). Both were already dead here: no `{ENV}_{ROLE}_API_TOKEN` key exists in `.env`, and the staging account exists so signup never fired. Re-provision a user by hand, or port the flow from git history (`8497851:scripts/api-login.ts`) into that hook, if one is ever needed again.
- **Known gap — `--role` selects credentials, and on staging only `user` authenticates**: the adapter re-resolves `{ENV}_{ROLE}_EMAIL` / `_PASSWORD` when `.env` provides them (verified: it does substitute), and falls back to the default pair when it does not, while still naming the token `API_TOKEN_<ROLE>_<ENV>`. The synced arbiter test requires that fallback (a named role must succeed on the default credentials), so the adapter cannot fail loudly on a role with no keys. Observed on staging: `--role admin` / `member` / `owner` do substitute the role pair and staging answers 401, so those runs mint nothing at all. Until those passwords are fixed, privilege comes from switching workspace on the working account, not from `--role`.
- **First entity wired**: `AtcApi` (`@api/AtcApi`) — real surface only: create (POST `/atcs` 201), update (PATCH `/atcs/{id}` 200), search (GET `/atcs/search` 200). No GET-list / GET-single / DELETE exist on ATCs.
- **OpenAPI source**: URL `https://staging-upexbunkai.vercel.app/api/openapi` (endpoint list: `bun run api:sync`). Facades: `@schemas/auth.types`, `@schemas/atc.types` (only files importing `@openapi`).
- **Test user + roles (staging snapshot)**: TWO models exist in this repo and only one authenticates.
  - **Works**: one account, `.env` `STAGING_USER_*`. `GET /me` reports it as `active_workspace_role: owner` with three workspaces — `bunkai-qa-auto-ec8c39` (owner), `bk337-admin-role-qa` (admin), `bk337-viewer-role-qa` (viewer), seeded by BK-337. Exercise a role by signing in with this account and switching workspace. `member` has no workspace.
  - **Does not work**: `.env` ALSO carries `STAGING_{ADMIN,MEMBER,OWNER}_{EMAIL,PASSWORD}` — four distinct accounts in total, all on the same domain. `POST /auth/check-email` returns `exists: true, confirmed: true` for the admin account, and `POST /auth/signin` returns 401 for admin, member and owner. These are real, email-confirmed accounts whose `.env` password does not authenticate; they are NOT placeholders for accounts nobody created. The `LOCAL_*` equivalents are populated too and untested (LOCAL is unprovisioned).
  - **Two retractions this section carried before**: that member/admin/viewer were never created (true before BK-337, wrong after), and that `STAGING_ADMIN_*` credentials do not exist (wrong: the keys are present and populated, they simply fail to authenticate). Check `.env` before asserting a key is absent.
- **Smoke**: `tests/e2e/auth/smoke.test.ts` `@critical` — owner email-first login lands on `/projects`. ATC keys: BK-311/312 (auth API) and BK-313/314 (auth UI), real Xray Tests under Story BK-166. BK-201/202/203 (atc) are still placeholders: on Jira they are an Epic and two Stories, not Tests, and need the same remap.
- **Discovery gaps**: no `member`-role workspace yet; first real ATC create needs a project→module→user-story→AC hierarchy (defer to `/test-automation`); LOCAL env unprovisioned (staging-only for now).
- **Gotcha**: a stale EXPORTED shell env `STAGING_USER_*` can shadow `.env` (bun does not override already-set `process.env`). After editing creds, RESTART the session — or export from `.env` inline for local runs.

### Jira instance 71 (migrated by `/jira-instance-migration`)

Jira moved `upexgalaxy69` → `upexgalaxy71`. All three config points now agree (`.env` `ATLASSIAN_URL`, `.agents/project.yaml` `atlassian_url`, machine-global `acli` session) and the earlier `jira.upexgalaxy.com` drift is closed.

- **`71` is a RESTORE of `69`, not a rename** — different cloudId, but same project `BK` (id `10005`) and same issue keys. The restore **reassigned custom-field IDs**: 121 ids kept their number while pointing at a different field, and 64 of 90 catalog slugs moved. A write with a stale id returns `200 OK` into the wrong field. Never carry a `customfield_*` id across instances.
- **Vanity `jira.upexgalaxy.com` already 302s to `71`** — published `/browse/` links survive. `scripts/sync-jira-issues.ts` `toDisplayUrl()` still rewrites the real host to the vanity for display links only; the REST API must keep hitting `upexgalaxy<N>.atlassian.net`.
- **`.env` `JIRA_TEST_STATUS_FIELD` is an instance-specific pin** (`customfield_10118` → `customfield_10082`). It is the one field id that lives outside `.agents/jira-fields.json`; re-read the `test_status` slug from that catalog after any migration. `config/variables.ts` no longer ships a hardcoded default.
- **Known gap**: `syncToJiraDirect()` in `tests/utils/jiraSync.ts` reads `config.tms.jira.testStatusField` directly — the slug-resolution fallback promised by the `variables.ts` comment is NOT implemented. Until it is, the `.env` pin is load-bearing.
- **`.agents/jira-required.yaml` is `bootstrapOnly`** — `bun run up` never syncs it. It had drifted far behind upstream (3 of 13 work types, no `fallback:` mechanism, 4 missing fields); ported from upstream verbatim on the same date. Re-check it against upstream after any boilerplate update.

### Jira instance 72 (migrated by `/jira-administration` mode `instance-migration`)

Jira moved `upexgalaxy71` → `upexgalaxy72`, a second restore with the same shape as the last one: different cloudId, same project `BK` (id `10005`), same issue keys, reassigned custom-field IDs.

- **The host now lives in ONE place: `.agents/project.yaml` → `issue_tracker.atlassian_url`.** `ATLASSIAN_URL` was deleted from `.env` during this migration and must never come back — a second copy is what goes stale. Read the value with `bun run --silent jira:url` (add `--slug` for the bare host `acli --site` wants). Resolver: `cli/lib/atlassian-instance.ts`.
- **`test_status` moved `customfield_10082` → `customfield_10144`, and its option IDs moved too** (`passed` `10143` → `10045`, `failed` `10144` → `10046`, `blocked` `10145` → `10047`, `n_r` `10142` → `10044`). On `72` the OLD id `customfield_10082` resolves to a real but different field, **"Workflow 🧬"** — so an un-repinned write returns `200 OK` straight into the wrong field. `.env` `JIRA_TEST_STATUS_FIELD` is re-pinned to `customfield_10144`; the known gap in `syncToJiraDirect()` (`tests/utils/jiraSync.ts`, no slug-resolution fallback) still makes that pin load-bearing.
- **`.agents/jira-required.yaml` had drifted by one work type**: upstream declares `subtask:` with `jira_issue_type: Sub-task | Task | Subtarea`, and `BK` names its subtask level **`Task`** (`subtask=True`). Without the declaration `jira:sync-workflows` skipped it silently. Adopted from upstream verbatim; the catalog gained the `subtask` work type.
- **`jira:sync-workflows` DOES need `--force` after an instance migration — the skill doctrine is wrong here.** Its per-slug idempotency guard (`scripts/sync-jira-workflows.ts`, the status and transition mapping passes) keeps any slug that already has an id, so a plain re-run reported "13 statuses mapped" for `story` while writing back the OLD instance's ids byte-for-byte. Eight of fourteen work types (`story`, `bug`, `defect`, `improvement`, `epic`, `test_case`, `tech_story`, `tech_debt`) came out stale that way: `ready_for_qa` still said `10007`, which on `72` is **Obsolete**; `in_test` said `10041`, which is **Cannot Reproduce**. `--force` re-resolves every slug and is safe unattended — prompts only fire on a slug collision or a no-match, so pipe `< /dev/null` and dry-run first. Verify afterwards by diffing every `statuses{}` id against `GET /rest/api/3/status`; 90/90 must match by name. **Superseded since the `5bcb7ea` boilerplate sync**: the script now re-resolves every mapped slug by its cached status NAME against live Jira and refreshes the id, so a plain run is enough after a migration (see the 74 note below); this paragraph records the old script.
- **Transition ids are workflow-local and DO survive a restore.** Zero of 152 moved in this migration (`ready_for_qa` stayed `23`, `ready_for_dev` `24`). An unchanged transition id is not evidence of a failed sync — statuses and custom fields are the ones that move.
- **The other two scripts' flags differ**: `jira:sync-fields` REQUIRES `--force`, and `jira:sync-link-types` has no `--force` flag at all (it is silently swallowed). Never use `--upex` for a real migration — it downloads the boilerplate authors' own workspace catalog.
- **Gotcha — the process environment outlives the files.** A session opened through the retired `.env`-exporting launcher snapshotted `.env` into `process.env` while `.env` still held an older `ATLASSIAN_URL` and `XRAY_CLIENT_*`, so those values shadowed `.env` for the whole session. Nothing is wrong in `~/.zshrc` (`env -i zsh -l` prints nothing) — the only fix is restarting the agent session. `bun run vars:env:check` reports it; prefix one-off commands with `env -u ATLASSIAN_URL` to work around it mid-session.

### Jira instance 74 (migrated by `/jira-administration` mode `instance-migration`)

Jira moved `upexgalaxy72` → `upexgalaxy74`, a third restore with the same shape: same project `BK`, same issue keys, reassigned custom-field and status ids. The vanity `jira.upexgalaxy.com` redirects to the new site.

- **It started half-migrated**: the machine-global `acli` session had already been re-logged to the new site while `issue_tracker.atlassian_url` still named the old one, so `acli` and the REST scripts read different instances with no error. Phase 0 of the migration is the only place that shows it: compare the yaml, `bun run --silent jira:url` and `acli jira auth status` before assuming which side is "before".
- **`test_status` moved again**, with new option ids, and the old id resolves to an unrelated field on the new site. The `.env` `JIRA_TEST_STATUS_FIELD` pin was re-set with `bun run env:set` to the `test_status` id in `.agents/jira-fields.json`; the known gap in `syncToJiraDirect()` still makes that pin load-bearing.
- **`jira:sync-workflows` needs no `--force` now**: a plain run re-resolves each mapped slug by its cached status name and refreshes the id (it logs `refreshed from live Jira` and counts `ids refreshed`); `--force` only re-picks every slug from scratch, which this migration used and did not need. Only a status renamed or deleted in Jira keeps its old id, with a warning. Status ids moved in every work type, transition ids moved none. Verify by diffing every `statuses{}` id against `GET /rest/api/3/status`.
- **`.agents/jira-required.yaml` was adopted from upstream verbatim** before the regeneration (it gained the `test_plan` and `test_execution` required statuses); it is `bootstrapOnly`, so re-check it at the next migration too.

### Jira instance upexguild1 (2026-12-13)

Jira repointed `upexgalaxy74` → `upexguild1` (`https://upexguild1.atlassian.net`).

- **Single host config updated**: `.agents/project.yaml` (`issue_tracker.atlassian_url`) now points to `https://upexguild1.atlassian.net`.
- **Display URL rewrite extended**: `toDisplayUrl()` in `scripts/sync-jira-issues.ts` now matches both `upexgalaxy<N>` and `upexguild<N>` Atlassian hosts so generated `/browse/` links continue rewriting to `https://jira.upexgalaxy.com` while REST API calls hit the real site.
- **Template/doc typo fixed**: corrected the trailing `.net` typo on the `https://jira.upexgalaxy.com` vanity URL across `.context/PBI/` templates, `.context/PBI/README.md`, and `.context/project-config.md`.

---

## 14. GIT STRATEGY (DOCS EXCEPTION)

<!-- git-flow-master:strategy:sdet -->

Code, test, and framework changes follow the **`sdet`** strategy declared in `.agents/project.yaml` and described in `## Git Strategy` above (branch off the active `test/<module>-suite` trunk, PR into it, never straight to `main`).

On top of that, this project carries one standing exception for non-code maintenance:

- **Docs, `.context/` files, `AGENTS.md`, `README.md`, `.agents/` config, skill prose, and other non-code maintenance** → repo owner (`saiotest` / Ely) pushes directly to `main`, gated by `git_strategy.policy.direct_push_to_protected` and `policy.admin_bypass` in `.agents/project.yaml`.
- **Code, test code, framework changes** (`tests/`, `api/`, `cli/`, `scripts/`, `config/`, KATA bases, fixtures, OpenAPI pipeline) → always via the sdet trunk + PR flow, never a direct push.

When the change type is ambiguous, default to branch + PR. `/git-flow-master` enforces this split automatically (auto-detects from changed paths and proposes the right route).

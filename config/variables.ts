/**
 * KATA Architecture - Environment Variables Configuration
 *
 * PROJECT-OWNED. `bun sync` never overwrites this file: every project adapts
 * its environments, its URLs, its credential map and its auth endpoints, and
 * that adaptation is the point.
 *
 * The synced half is `config/variables.core.ts`. It holds the `.env` bootstrap,
 * the Atlassian instance-resolver wiring, and the TMS / browser / reporting
 * blocks that synced code reads. Those used to live here, which meant an
 * adapted copy of this file stopped receiving resolver fixes — and the resolver
 * feeds `config.tms.jira.url`, the host the Jira-Direct TMS provider WRITES
 * results back onto. A stale host there does not fail loudly; it writes to the
 * wrong site in silence.
 *
 * WHAT TO EDIT HERE: `Environment`, `UserRole`, `envDataMap`,
 * `userCredentialsMap`, `resolveTestUser()`, and the `auth` block. Everything else is imported and should be changed upstream.
 *
 * Bun automatically loads .env files - no dotenv dependency needed.
 * But the Playwright VSCode extension requires reading process.env as Node.js,
 * so the core calls loadEnvFile() at import time.
 *
 * Usage:
 *   import { config, env } from '@variables';
 */

import {
  BROWSER_CONFIG,
  CORE_ENV,
  REPORTING_CONFIG,
  TMS_CONFIG,
} from './variables.core';

// ============================================
// Environment Type Definitions
// ============================================

export type Environment = 'local' | 'staging'; // Add more when needed (e.g., 'production')

// RBAC roles mirrored from Bunkai TMS (viewer/member/admin/owner). 'user' is the
// default/legacy role that maps to the original {ENV}_USER_* keys for backward
// compatibility. Each role resolves credentials and an optional PAT independently.
export type UserRole = 'user' | 'viewer' | 'member' | 'admin' | 'owner';

// ============================================
// Test-User Credentials (variables from .env)
// Which variable holds which environment's credentials is project vocabulary,
// so the read stays here rather than in the synced core.
//
// Nothing validates these up front: not the installer, not the doctor, not the
// env schema, not `test:env:check`. The framework has no opinion on whether
// your app has a login. The one consumer that needs a value is `config.testUser`
// below, which throws a NAMED error the moment something reads it while the
// pair for the active environment is empty. The two auth setups in
// `tests/setup/` read it at t=0, so a missing credential is the first line of
// the run instead of an app-side login failure.
// ============================================

const {
  LOCAL_USER_EMAIL, // Used when TEST_ENV=local
  LOCAL_USER_PASSWORD, // Used when TEST_ENV=local
  STAGING_USER_EMAIL, // Used when TEST_ENV=staging
  STAGING_USER_PASSWORD, // Used when TEST_ENV=staging
} = process.env;

const userCredentialsMap: Record<Environment, { email: string, password: string }> = {
  local: {
    email: LOCAL_USER_EMAIL ?? '',
    password: LOCAL_USER_PASSWORD ?? '',
  },
  staging: {
    email: STAGING_USER_EMAIL ?? '',
    password: STAGING_USER_PASSWORD ?? '',
  },
};

/**
 * The names `.env` uses for each environment's pair, for the error message
 * only. Keep in step with the destructuring above when you rename them.
 */
const userCredentialVarNames: Record<Environment, { email: string, password: string }> = {
  local: { email: 'LOCAL_USER_EMAIL', password: 'LOCAL_USER_PASSWORD' },
  staging: { email: 'STAGING_USER_EMAIL', password: 'STAGING_USER_PASSWORD' },
};

// ============================================
// Environment Detection
// ============================================

export const env = {
  ...CORE_ENV,
  current: CORE_ENV.current as Environment,
  isLocal: CORE_ENV.current === 'local',
  isStaging: CORE_ENV.current === 'staging',
} as const;

// ============================================
// Role-aware credential resolution (multi-user per environment)
// ============================================
//
// Reads role-scoped env vars on demand: {ENV}_{ROLE}_EMAIL, {ENV}_{ROLE}_PASSWORD
// and {ENV}_{ROLE}_API_TOKEN. The 'user' role keeps the legacy {ENV}_USER_* keys.
// Like the credential map above, this read stays in the project half: role and
// variable names are project vocabulary, never the synced core's.
//
// Examples:
//   resolveTestUser('user')             → LOCAL_USER_EMAIL / LOCAL_USER_PASSWORD
//   resolveTestUser('admin', 'staging') → STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD
//                                          STAGING_ADMIN_API_TOKEN (for PAT auth)

export interface TestUserCredentials {
  email: string
  password: string
  apiToken: string
}

export function resolveTestUser(
  role: UserRole = 'user',
  environment: Environment = env.current,
): TestUserCredentials {
  const ENV = environment.toUpperCase();
  const ROLE = role.toUpperCase();
  return {
    email: process.env[`${ENV}_${ROLE}_EMAIL`] ?? '',
    password: process.env[`${ENV}_${ROLE}_PASSWORD`] ?? '',
    apiToken: process.env[`${ENV}_${ROLE}_API_TOKEN`] ?? '',
  };
}

// ============================================
// ENV DATA Mapping (hardcoded - not secrets because these are not sensitive data like credentials)
// ============================================

const envDataMap: Record<
  Environment,
  { base: string, api: string, user: { email: string, password: string } }
> = {
  local: {
    base: 'http://localhost:3000',
    api: 'http://localhost:3000/api/v1',
    user: userCredentialsMap.local,
  },
  staging: {
    // Staging URL TBD — BK-29 marks staging as "por publicar" pre-GA.
    // Tentative host from .agents/project.yaml; update once Bunkai publishes it.
    base: 'https://staging-upexbunkai.vercel.app',
    api: 'https://staging-upexbunkai.vercel.app/api/v1',
    user: userCredentialsMap.staging,
  },
};
// The point of use for TEST_ENV. A value this file does not declare used to
// crash on `undefined.base` a few lines down; now it says which variable, which
// value, and which names this project accepts.
function resolveEnvData(): (typeof envDataMap)[Environment] {
  const data: (typeof envDataMap)[Environment] | undefined = envDataMap[env.current];
  if (data === undefined) {
    throw new Error(
      `TEST_ENV=${String(env.current)} names an environment this project does not declare. `
      + `Valid values (config/variables.ts envDataMap): ${Object.keys(envDataMap).join(', ')}. `
      + 'Add the environment there (and to the Environment type) or fix TEST_ENV in .env.',
    );
  }
  return data;
}
const envData = resolveEnvData();

/**
 * The active environment's test user, read at the point of use.
 *
 * Throws a NAMED error when either half is empty, so an unset credential fails
 * on the first read (the `ui-setup` / `api-setup` projects, or `bun run
 * api:login`) with the variable names, instead of surfacing later as a login
 * rejected by the app under test. A project whose app has no login never reads
 * this and never sees the error: remove the setup projects from
 * `playwright.config.ts` and `testUser` is simply never touched.
 */
function readTestUser(): { email: string, password: string } {
  const user = envData.user;
  if (user.email !== '' && user.password !== '') { return user; }
  const names = userCredentialVarNames[env.current];
  const missing = [user.email === '' ? names.email : null, user.password === '' ? names.password : null]
    .filter((n): n is string => n !== null);
  throw new Error(
    `Test user for TEST_ENV=${env.current} is not set: ${missing.join(', ')} `
    + '(declared in config/variables.ts, values in .env). '
    + 'No login in your app? Remove the ui-setup / api-setup projects from playwright.config.ts.',
  );
}

function readViewerUser(): { email: string, password: string } {
  const { email, password } = resolveTestUser('viewer');
  if (email !== '' && password !== '') { return { email, password }; }
  const prefix = `${env.current.toUpperCase()}_VIEWER`;
  const missing = [email === '' ? `${prefix}_EMAIL` : null, password === '' ? `${prefix}_PASSWORD` : null]
    .filter((n): n is string => n !== null);
  throw new Error(`Viewer test user for TEST_ENV=${env.current} is not set: ${missing.join(', ')} (values in .env).`);
}

/**
 * Pre-existing hierarchy the ATC integration specs attach new ATCs to.
 *
 * A workspace can hit its project limit (POST /projects -> 422), and the ATC
 * API has no DELETE, so the specs reuse an existing project/module/user-story/
 * acceptance-criterion instead of building one per run. Ids are per environment
 * ({ENV}_ATC_*) and read at the point of use: an unset one fails with its name.
 */
export interface AtcTarget {
  projectId: string
  moduleId: string
  userStoryId: string
  acceptanceCriterionId: string
}

function readAtcTarget(): AtcTarget {
  const ENV = env.current.toUpperCase();
  const names = {
    projectId: `${ENV}_ATC_PROJECT_ID`,
    moduleId: `${ENV}_ATC_MODULE_ID`,
    userStoryId: `${ENV}_ATC_USER_STORY_ID`,
    acceptanceCriterionId: `${ENV}_ATC_AC_ID`,
  } satisfies Record<keyof AtcTarget, string>;
  const missing = Object.values(names).filter(name => (process.env[name] ?? '') === '');
  if (missing.length > 0) {
    throw new Error(
      `ATC target hierarchy for TEST_ENV=${env.current} is not set: ${missing.join(', ')} `
      + '(values in .env, see .env.example).',
    );
  }
  return {
    projectId: process.env[names.projectId] ?? '',
    moduleId: process.env[names.moduleId] ?? '',
    userStoryId: process.env[names.userStoryId] ?? '',
    acceptanceCriterionId: process.env[names.acceptanceCriterionId] ?? '',
  };
}

// ============================================
// Main Configuration Object
// ============================================

export const config = {
  // URLs - selected by TEST_ENV from urlMap
  baseUrl: envData.base,
  apiUrl: envData.api,

  // Authentication config (Bunkai endpoints - relative to apiUrl which already includes /api/v1)
  auth: {
    loginEndpoint: '/auth/signin',
    signupEndpoint: '/auth/signup',
    tokenEndpoint: '/tokens', // PAT mint endpoint (session-authenticated); also intercepted for token via page.waitForResponse
    meEndpoint: '/me',
    tokenLifetimeSeconds: 86400, // 24 hours (1 day) — PATs default to no expiry; this is just the local-cache hint
    // Storage paths for authenticated sessions
    storageStatePath: '.auth/user.json',
    apiStatePath: '.auth/api-state.json',
    // NDJSON ledger of PAT ids minted by THIS tooling (setups + the real-login spec); the global teardown revokes them.
    mintedPatsPath: '.auth/minted-pats.ndjson',
  },

  // Test User (configure in .env). A getter: validated on first read, by name.
  get testUser(): { email: string, password: string } {
    return readTestUser();
  },

  get viewerUser(): { email: string, password: string } {
    return readViewerUser();
  },

  // Existing project/module/story/AC the ATC specs write into. A getter: validated on first read, by name.
  get atcTarget(): AtcTarget {
    return readAtcTarget();
  },

  // TMS / Browser / Reporting — synced (config/variables.core.ts)
  tms: TMS_CONFIG,
  browser: BROWSER_CONFIG,
  reporting: REPORTING_CONFIG,
} as const;

# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/milestones/refuseViewerArchiveRestore.test.ts >> BK-1899: A Viewer cannot archive or restore a Milestone >> BK-2048: should offer a Viewer no archive or restore and refuse the request given a Viewer role (active)
- Location: tests/e2e/milestones/refuseViewerArchiveRestore.test.ts:60:5

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 429
```

# Test source

```ts
  16  |  * Endpoints (relative to config.apiUrl, which already ends in /api/v1):
  17  |  * - POST /auth/signin - Authenticate; returns { user, session, pat }
  18  |  * - GET  /me          - Get current user info (requires auth)
  19  |  *
  20  |  * NOTE: a successful signin also sets the Supabase session cookie
  21  |  * (`sb-<ref>-auth-token`) on the request context, so a `/me` call on the SAME
  22  |  * context would pass on the cookie alone. The ATCs verify `/me` from a fresh,
  23  |  * cookie-less context instead, so the check proves the credential under test.
  24  |  */
  25  | 
  26  | import type { APIResponse } from '@playwright/test';
  27  | import type { SigninRequest, SigninResponse, UserInfoResponse } from '@schemas/auth.types';
  28  | import type { TestContextOptions } from '@TestContext';
  29  | 
  30  | import { ApiBase } from '@api/ApiBase';
  31  | import { expect, request } from '@playwright/test';
  32  | import { atc, step } from '@utils/decorators';
  33  | 
  34  | // Re-export types for consumers that import from AuthApi
  35  | export type { SigninRequest, SigninResponse } from '@schemas/auth.types';
  36  | 
  37  | // ============================================
  38  | // Auth API Component
  39  | // ============================================
  40  | 
  41  | export class AuthApi extends ApiBase {
  42  |   constructor(options: TestContextOptions) {
  43  |     super(options);
  44  |   }
  45  | 
  46  |   // ============================================
  47  |   // Helpers - Read-only operations (no @atc)
  48  |   // ============================================
  49  | 
  50  |   /**
  51  |    * Helper: Get current authenticated user info.
  52  |    *
  53  |    * Read-only GET — used as a verification step inside ATCs
  54  |    * or for test-level assertions. Not an ATC because it's
  55  |    * just a data retrieval, not a complete action flow.
  56  |    *
  57  |    * @returns Tuple with response and user info
  58  |    */
  59  |   @step
  60  |   async getCurrentUser(): Promise<[APIResponse, UserInfoResponse]> {
  61  |     const [response, body] = await this.apiGET<UserInfoResponse>(this.config.auth.meEndpoint);
  62  |     return [response, body];
  63  |   }
  64  | 
  65  |   /**
  66  |    * Private helper: GET /me from a FRESH request context (no cookies, no
  67  |    * stored auth state). Sends only the given Bearer token, or none at all.
  68  |    */
  69  |   private async getMeInIsolation(token?: string): Promise<[APIResponse, UserInfoResponse]> {
  70  |     const isolated = await request.newContext({ ignoreHTTPSErrors: true });
  71  |     try {
  72  |       const headers: Record<string, string> = token
  73  |         ? { ...this.requestHeaders, Authorization: [redacted]
  74  |         : { ...this.requestHeaders };
  75  |       const response = await isolated.get(this.apiEndpoint(this.config.auth.meEndpoint), { headers });
  76  |       const body = await this.getResponseJsonObject<UserInfoResponse>(response);
  77  |       return [response, body];
  78  |     }
  79  |     finally {
  80  |       await isolated.dispose();
  81  |     }
  82  |   }
  83  | 
  84  |   /**
  85  |    * Helper: Revoke a PAT (DELETE /tokens/{id}) - test cleanup, not an ATC.
  86  |    *
  87  |    * The route is session-only: a Bearer PAT is rejected (403), even the token's
  88  |    * own. So this sends NO Authorization header and relies on the session cookie
  89  |    * that `signIn` left on this request context.
  90  |    *
  91  |    * @param tokenId - `pat.id` from the sign-in response
  92  |    */
  93  |   @step
  94  |   async revokeToken(tokenId: [redacted] Promise<APIResponse> {
  95  |     const response = await this.request.delete(this.apiEndpoint(`${this.config.auth.tokenEndpoint}/${tokenId}`), {
  96  |       headers: { Accept: '*/*' },
  97  |     });
  98  |     expect(response.status()).toBe(204);
  99  |     return response;
  100 |   }
  101 | 
  102 |   /**
  103 |    * Helper: open a cookie session (POST /auth/signin) WITHOUT being an ATC, for
  104 |    * cleanup code that needs the session-only revoke route. Sends no Bearer and
  105 |    * attaches nothing to Allure (the body carries the password and the PAT).
  106 |    * Sign-in mints a PAT of its own, so the caller must revoke the returned id.
  107 |    *
  108 |    * @returns id of the PAT this sign-in minted
  109 |    */
  110 |   @step
  111 |   async openSession(email: string, password: [redacted] Promise<string> {
  112 |     const response = await this.request.post(this.apiEndpoint(this.config.auth.loginEndpoint), {
  113 |       headers: { 'Accept': '*/*', 'Content-Type': 'application/json' },
  114 |       data: { email, password } satisfies SigninRequest,
  115 |     });
> 116 |     expect(response.status()).toBe(200);
      |                               ^ Error: expect(received).toBe(expected) // Object.is equality
  117 |     const body = await this.getResponseJsonObject<SigninResponse>(response);
  118 |     expect(body.pat?.id).toBeDefined();
  119 |     return body.pat.id;
  120 |   }
  121 | 
  122 |   // ============================================
  123 |   // ATCs - Complete Test Cases (ACTION + VERIFICATION)
  124 |   // ============================================
  125 | 
  126 |   /**
  127 |    * ATC: Sign in with valid credentials - expects success (200)
  128 |    *
  129 |    * Complete flow:
  130 |    * 1. POST credentials to /auth/signin (ACTION)
  131 |    * 2. Validate the session + minted PAT are present (VERIFICATION)
  132 |    * 3. GET /me with ONLY the minted PAT (fresh context) returns 200 for the same user
  133 |    *
  134 |    * The PAT (bk_pat_...) is automatically set as the Bearer token for
  135 |    * subsequent API requests.
  136 |    *
  137 |    * @param email - Account email
  138 |    * @param password - Account password
  139 |    * @returns Tuple with response, parsed body, and sent payload
  140 |    */
  141 |   @atc('BK-311')
  142 |   async signIn(
  143 |     email: string,
  144 |     password: [redacted]
  145 |   ): Promise<[APIResponse, SigninResponse, SigninRequest]> {
  146 |     const payload: SigninRequest = { email, password };
  147 | 
  148 |     // ACTION: POST sign-in credentials
  149 |     const [response, body, sentPayload] = await this.apiPOST<SigninResponse, SigninRequest>(
  150 |       this.config.auth.loginEndpoint,
  151 |       payload,
  152 |     );
  153 | 
  154 |     // Fixed assertions - validates successful authentication
  155 |     expect(response.status()).toBe(200);
  156 |     expect(body.user).toBeDefined();
  157 |     expect(body.session?.access_token).toBeDefined();
  158 |     expect(body.pat?.token).toBeDefined();
  159 | 
  160 |     // VERIFICATION: the minted PAT alone authenticates GET /me
  161 |     const [meResponse, meBody] = await this.getMeInIsolation(body.pat.token);
  162 |     expect(meResponse.status()).toBe(200);
  163 |     expect(meBody.user?.id).toBe(body.user.id);
  164 | 
  165 |     // Store the PAT for subsequent Bearer-authenticated requests
  166 |     this.setAuthToken(body.pat.token);
  167 | 
  168 |     return [response, body, sentPayload];
  169 |   }
  170 | 
  171 |   /**
  172 |    * ATC: Sign in with invalid credentials - expects error (401)
  173 |    *
  174 |    * Complete flow:
  175 |    * 1. POST invalid credentials to /auth/signin (ACTION)
  176 |    * 2. Validate the request was rejected and no PAT was issued (VERIFICATION)
  177 |    * 3. GET /me without any credential (fresh context) returns 401
  178 |    *
  179 |    * @param email - Account email
  180 |    * @param password - Wrong password
  181 |    * @returns Tuple with error response, parsed body, and sent payload
  182 |    */
  183 |   @atc('BK-312')
  184 |   async signInWithInvalidCredentials(
  185 |     email: string,
  186 |     password: [redacted]
  187 |   ): Promise<[APIResponse, Record<string, unknown>, SigninRequest]> {
  188 |     const payload: SigninRequest = { email, password };
  189 | 
  190 |     // ACTION: POST invalid credentials
  191 |     const [response, body, sentPayload] = await this.apiPOST<Record<string, unknown>, SigninRequest>(
  192 |       this.config.auth.loginEndpoint,
  193 |       payload,
  194 |     );
  195 | 
  196 |     // Fixed assertions - validates rejection (no session/PAT issued)
  197 |     expect(response.status()).toBe(401);
  198 |     expect(response.ok()).toBe(false);
  199 |     expect(body.pat).toBeUndefined();
  200 | 
  201 |     // VERIFICATION: no usable session exists — GET /me without credential is rejected
  202 |     const [meResponse] = await this.getMeInIsolation();
  203 |     expect(meResponse.status()).toBe(401);
  204 | 
  205 |     return [response, body, sentPayload];
  206 |   }
  207 | }
  208 | 
```
# Performance module security checklist review

Date: 2026-12-04. Replacement for closed PR #88, reconciled with origin/main at e91f9ea (merged PRs #83?#87). Checklist counts retain the original audit categorization.

46 of 90 checkpoints pass at repository scope: 37 already satisfied and 9 newly cleared. 16 partial, 19 need operational verification, 1 missing, and 8 not applicable. N/A and unverified items are not counted as cleared.

## Scope and interpretation

This is a source/configuration review with targeted automated tests, not a penetration-test certification or live infrastructure audit. PASS means the stated control is evidenced at repository scope; it does not certify every endpoint free of vulnerabilities. FIXED counts newly cleared checklist rows, not distinct fixes (rate limiting appears three times). Broad guarantees are left PARTIAL when coverage is incomplete. Deployment controls are VERIFY until operational evidence exists. No production configuration or real employee data was changed.

The module has no file-upload feature and uses SQL rather than MongoDB. Generated letter downloads still require authorization. pnpm-lock.yaml and frozen-lockfile installs satisfy the npm-specific lockfile/install intent.

## Changes and validation

- Isolated login/API limiter counters and prevented production bypass.
- Removed persistent browser tokens; restore identity with the existing HttpOnly refresh cookie, share refresh requests, reject stale refresh completions, purge legacy storage, and provide a retry for restoration outages.
- Removed raw SSO console errors and auth email/name log messages, log 401/403/429 as security events, and use Express-validated client IPs.
- Moved repository Node targets to 24 LTS; added weekly Dependabot configuration; patched i18next.
- Reject explicit HTTP/unsafe production API URLs at build time.
- 451 server tests, 14 API-client tests and 6 security browser tests passed; full monorepo build passed. Insecure production API URL build rejected as expected. Production dependency audit: zero known vulnerabilities after patch. Outdated-package check completed; not all packages were upgraded to latest.

## Important remaining work

- Coordinate email verification with the EmpCloud identity owner.
- Complete endpoint schema and authorization/ownership matrices, then add missing negative tests.
- Add global backend log redaction, complete audit-event coverage, and configure deployed alerts.
- Migrate client nginx to a non-root runtime and validate deployment port mappings.
- Verify TLS/redirect, DB grants/encryption/backups, private networks, SSH/firewall, host patches and monitoring with the deployment owner.
- Run broader XSS/injection tests and authenticated ZAP scans against an authorized staging environment.
- The merged PR #83 API-client session-generation guards and late-401 reuse are preserved with in-memory tokens. Existing browser fixtures now mock cookie restoration and authenticated identity rather than seeding browser tokens. All browser workflows use Node 24.

## External references

- [Node.js release support](https://nodejs.org/en/about/previous-releases): Node 20 is EOL; Node 24 is supported LTS.
- [i18next advisory GHSA-6jcc-5g8w-32mx](https://github.com/i18next/i18next/security/advisories/GHSA-6jcc-5g8w-32mx): fixed in 26.3.4. The vulnerable path requires untrusted deep resource merging; no such application use was found, but the dependency was patched.

## Repository evidence index

Authentication: `packages/server/src/services/auth/`, `packages/server/src/api/routes/auth.routes.ts`, `packages/server/src/api/middleware/auth.middleware.ts`, and `packages/client/src/lib/session.ts`.

Authorization: `packages/server/src/security/`, feature route/service ownership checks, and security/policy tests. Validation: `packages/shared/src/validators/`. HTTP controls: `packages/server/src/index.ts` and `packages/server/src/config/validate.ts`. SQL: `packages/server/src/db/adapters/knex.adapter.ts`. Documents: `packages/server/src/api/routes/letter.routes.ts` and `packages/server/src/services/letter/performance-letter.service.ts`.

Build/deploy: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`, `docker/`, `.gitignore`, `pnpm-lock.yaml`, and `docs/production-runbook.md`. Browser regressions: `tests/security/session.spec.ts`.


## 1. Authentication and Authorization

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 1.1 | Implement secure login and logout. | PASS | Auth routes/services, cookie logout, and session browser tests; production TLS still requires deployment verification. |
| 1.2 | Use secure password hashing (bcrypt or Argon2). | PASS | auth.service.ts uses bcrypt cost 12 for registration and password changes/resets. |
| 1.3 | Implement proper session or JWT authentication. | PASS | auth.middleware.ts verifies HS256 signatures; SSO uses configured RS256 verification and stored grants. |
| 1.4 | Set token expiration and secure refresh-token handling. | PASS | auth.service.security.test.ts and auth.routes.security.test.ts cover expiry, rotation, cookie options and replay controls. |
| 1.5 | Implement role-based access control (Admin, Manager, Employee). | PASS | security/roles.ts, policy-engine.ts and role/policy tests cover canonical employee, manager and administrator roles. |
| 1.6 | Verify permissions on every protected backend API. | PARTIAL | Protected routers have authentication and policies, but every endpoint/alias has not received a complete permission-matrix audit. |
| 1.7 | Prevent users from accessing other users' data by changing IDs. | PARTIAL | Goal/review/analytics/letter ownership controls and tests exist; exhaustive cross-user/cross-tenant coverage is not established. |
| 1.8 | Implement account lockout or rate limiting for repeated failed logins. | FIXED | Separated auth and API rate-limit counters/windows; production cannot bypass rate limiting. Single-process protection only; use shared storage before horizontal scaling. |
| 1.9 | Implement secure password reset and email verification. | PARTIAL | Has hashed, expiring password-reset tokens; no email-verification flow in this module. Coordinate verification with EmpCloud identity owner. |

## 2. React Frontend Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 2.1 | Avoid storing authentication tokens in localStorage. | FIXED | New lib/session.ts holds access tokens in memory. Startup purges legacy stored tokens and restores identity through HttpOnly refresh cookie plus /auth/me. |
| 2.2 | Never store API secrets or database credentials in frontend code. | PASS | Inspected client source/config: public VITE settings only; backend credentials are read in server config. |
| 2.3 | Avoid using dangerouslySetInnerHTML. | PASS | No dangerouslySetInnerHTML use found; letter view renders text. |
| 2.4 | Sanitize user-generated HTML before rendering. | PASS | React renders user text with escaping; performance-letter.service.ts escapeHtml escapes generated document content. No user HTML rendering feature. |
| 2.5 | Do not rely on frontend role checks to protect APIs. | PASS | Server authenticate/authorize and service policies enforce access independently of React navigation. |
| 2.6 | Validate user inputs before submitting them. | PARTIAL | Forms use HTML constraints and shared validators in places; not every form has complete client validation. |
| 2.7 | Use HTTPS for all API requests. | VERIFY | Production build now rejects explicit non-HTTPS API URLs. Relative URLs inherit the public origin, whose TLS/redirect needs deployment verification. |
| 2.8 | Avoid exposing sensitive information in browser console logs. | FIXED | Removed raw SSO Axios error logging, which could include the token-bearing request configuration. |
| 2.9 | Keep React and frontend dependencies updated. | FIXED | Audited production dependencies and upgraded i18next to patched 26.3.4+. Zero known audit findings after change; Dependabot configured. This does not mean every dependency is latest. |

## 3. Node.js Backend Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 3.1 | Validate all request bodies, query parameters, and route parameters. | PARTIAL | Zod schemas cover many mutations; some query/alias parameters still use casts/manual checks (e.g. users.routes.ts and goal tree). Needs route-by-route schema coverage. |
| 3.2 | Use input validation libraries such as Zod, Joi, or express-validator. | PASS | Shared Zod validators are used throughout backend routes. |
| 3.3 | Use Helmet to configure security headers. | PASS | index.ts installs Helmet; documentation CSP relaxation is gated by configuration. |
| 3.4 | Configure CORS to allow only trusted origins. | PASS | Production config rejects wildcard, HTTP and localhost CORS origins; index.ts checks the configured allowlist. |
| 3.5 | Implement rate limiting for sensitive APIs. | FIXED | API and auth limiter instances now have independent stores; sensitive auth routes use the stricter window. |
| 3.6 | Use centralized error handling. | PASS | Central error.middleware.ts handles AppError, Zod and unhandled errors. |
| 3.7 | Do not expose stack traces or internal errors in production. | PASS | Production error middleware masks internal errors and does not return stacks. |
| 3.8 | Avoid using eval() or executing user-supplied code. | PASS | No execution of user-supplied code or eval found in application source; Swagger CSP exception is not an application input-execution path. |
| 3.9 | Keep Node.js on a supported LTS version. | FIXED | Docker builders/runtime, CI, .nvmrc, engines and runbook now target supported Node 24. Actual PM2 host upgrade is an operator step. |

## 4. Database Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 4.1 | Use parameterized SQL queries to prevent SQL injection. | PASS | Knex builders and parameter bindings used; search adapter uses LOWER(??) LIKE ? with bound identifiers/values. |
| 4.2 | Avoid passing unvalidated user input directly into MongoDB queries. | N/A | This module uses SQL/Knex, not MongoDB. |
| 4.3 | Use a dedicated database account with minimum required permissions. | VERIFY | Credentials are configurable; deployed DB grants and separate migration/runtime accounts cannot be verified from source. |
| 4.4 | Do not expose database ports publicly. | VERIFY | No deployment network/firewall evidence available; verify DB listener and public port exposure. |
| 4.5 | Encrypt sensitive data where appropriate. | VERIFY | Passwords/reset/refresh secrets are hashed; database/storage encryption and transport encryption need operational evidence. |
| 4.6 | Never return passwords, password hashes, or sensitive fields in API responses. | PASS | Auth session/profile and users lookup responses explicitly select public fields; password/hash not included in inspected response paths. |
| 4.7 | Maintain encrypted backups and test database restoration. | VERIFY | Runbook requires backup/restore process, but encrypted backups and restore-drill results were not provided. |

## 5. File Upload Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 5.1 | Validate file type and actual file content. | N/A | No multipart/file-upload endpoint or upload dependency exists in current module. |
| 5.2 | Restrict file size and upload limits. | N/A | No upload feature. JSON body limits are configured separately. |
| 5.3 | Generate server-side filenames. | N/A | No user-uploaded files. |
| 5.4 | Store uploaded files outside the public web directory. | N/A | No user-uploaded files or public upload directory served by application. |
| 5.5 | Scan files for malware where appropriate. | N/A | No upload ingestion path requiring malware scanning. |
| 5.6 | Restrict file access through backend authorization. | PASS | Generated letter downloads are authenticated and limited to the recipient or letter administrator (letter.routes.ts). |
| 5.7 | Prevent users from accessing other users' uploaded files. | N/A | No uploaded records. Generated document ownership is checked separately under 5.6. |

## 6. API Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 6.1 | Use HTTPS for all production APIs. | VERIFY | APP_URL/CORS require HTTPS in production; external TLS termination is not verified. |
| 6.2 | Validate all incoming data. | PARTIAL | Same schema-coverage gap as 3.1; do not count validation-library usage as universal validation. |
| 6.3 | Implement authentication on protected endpoints. | PASS | Feature routers require authenticate; public auth/health endpoints are intentionally exempt. |
| 6.4 | Implement authorization for sensitive operations. | PASS | Administrative role gates and review/outcome policies protect sensitive operations; exhaustive matrix remains under 1.6. |
| 6.5 | Apply rate limiting to prevent abuse. | FIXED | Corrected shared-counter collision; API limiter enforces its own request window. |
| 6.6 | Avoid exposing internal API details. | PASS | Production docs/diagnostics default off and error responses mask internal failures. |
| 6.7 | Restrict HTTP methods to those actually required. | PASS | Express routes register explicit HTTP verbs; no generic all-method mutation handlers found. |
| 6.8 | Implement pagination and limits for list APIs. | PARTIAL | Pagination schema and capped user lists exist; some tree/analytics endpoints and internal lists have different or high limits. Not a universal bound guarantee. |
| 6.9 | Validate resource ownership before update or delete operations. | PARTIAL | Ownership checks exist for goals/reviews/feedback/letters; all update/delete paths need exhaustive negative tests before full clearance. |

## 7. Environment Variables and Secrets

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 7.1 | Store database credentials and API keys in environment variables or a secrets manager. | PASS | Server config reads secrets from environment; deployment workflow uses GitHub environment secrets. |
| 7.2 | Add .env files to .gitignore. | PASS | .gitignore excludes .env, local env files and deployment secret files; tracked env file is .env.example. |
| 7.3 | Never commit secrets to GitHub. | VERIFY | No live env files tracked in current tree; full Git history and organization secret-scanner results not audited. Cannot certify never committed. |
| 7.4 | Never expose private environment variables through React build variables. | PASS | Vite public variables are API/SSO URLs and return origins; Docker build args do not include private server secrets. |
| 7.5 | Rotate credentials if they are accidentally exposed. | VERIFY | Credential rotation is an operational action; no confirmed exposure or rotation evidence supplied. |
| 7.6 | Use separate secrets for development, testing, and production. | VERIFY | CI uses test credentials and deployment environment secrets; uniqueness/isolation of actual production credentials is unverified. |

## 8. Dependencies and Packages

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 8.1 | Run npm audit regularly. | PASS | CI runs pnpm audit --prod; performed again in this review with zero known findings after patch. |
| 8.2 | Check outdated packages using npm outdated. | FIXED | Ran pnpm outdated -r (pnpm equivalent of npm outdated); remaining version upgrades require compatibility review. |
| 8.3 | Remove unused npm packages. | PARTIAL | No complete unused-dependency analysis performed; do not remove server/build packages based only on direct import counts. |
| 8.4 | Commit package-lock.json. | PASS | pnpm-lock.yaml is committed. This pnpm workspace should not add a competing package-lock.json. |
| 8.5 | Use npm ci for reproducible builds. | PASS | CI and Docker use pnpm install --frozen-lockfile, the pnpm reproducible-install equivalent of npm ci. |
| 8.6 | Review dependency updates before deploying. | VERIFY | CI gates releases; mandatory dependency review/branch protection settings need GitHub administrator evidence. |
| 8.7 | Enable Dependabot or another dependency vulnerability scanner. | PASS | Existing CI dependency audit plus new weekly Dependabot configuration for npm, GitHub Actions and Docker. |

## 9. Server and Deployment Security

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 9.1 | Use HTTPS with valid SSL/TLS certificates. | VERIFY | Certificate validity and deployed TLS termination not accessible in this repository review. |
| 9.2 | Redirect HTTP traffic to HTTPS. | VERIFY | Internal nginx listens HTTP behind a proxy; public HTTP-to-HTTPS redirect must be verified at the external edge. |
| 9.3 | Keep the operating system and server packages updated. | VERIFY | Host OS patching is outside repository. Node images are updated but no fleet patch inventory available. |
| 9.4 | Expose only required ports. | VERIFY | Docker EXPOSE metadata is not a firewall; actual service bindings need deployment inspection. |
| 9.5 | Restrict SSH access. | VERIFY | Runbook calls for restricted SSH identity and pinned host fingerprint; actual sshd/account policy not verified. |
| 9.6 | Run Node.js processes with minimum privileges. | PARTIAL | Server Dockerfile uses appuser; actual PM2 deployment-user privileges not verified. |
| 9.7 | Use secure Docker configurations. | PARTIAL | Multistage builds, healthchecks and non-root server exist; runtime capability/read-only filesystem/secret policies require deployment hardening. |
| 9.8 | Avoid running containers as root. | PARTIAL | Server image is non-root; nginx client base still has root master process. A non-root port/runtime migration remains. |
| 9.9 | Keep databases and internal services on private networks. | VERIFY | Database/Redis/private-network isolation requires deployment network evidence. |
| 9.10 | Configure firewall rules. | VERIFY | Firewall configuration is not managed or available in this repository. |

## 10. Logging and Monitoring

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 10.1 | Log authentication failures and suspicious activity. | PASS | Request context logs failed statuses; now emits dedicated warning events for 401/403/429 without body, token or query string. |
| 10.2 | Monitor repeated unauthorized API requests. | PARTIAL | Denied-request structured events now available; no deployed aggregation/threshold monitor verified. |
| 10.3 | Avoid logging passwords, tokens, and sensitive personal information. | PARTIAL | Removed auth email/name interpolation and browser SSO error logs; other backend error objects may still carry sensitive metadata. Needs global redaction policy. |
| 10.4 | Implement centralized application logging. | PASS | Winston provides centralized structured application logging; production collector/retention remains an operator responsibility. |
| 10.5 | Monitor server CPU, memory, and disk usage. | VERIFY | Health endpoints exist, but host CPU/memory/disk dashboards and monitoring agent are unverified. |
| 10.6 | Set up alerts for unusual activity. | VERIFY | No deployed suspicious-activity alert rules or notification delivery evidence. |
| 10.7 | Maintain an audit log for sensitive operations. | PARTIAL | Review outcomes/corrections/calibration have audit_logs; complete coverage for all sensitive operations is not established. |

## 11. Security Testing

| ID | Checkpoint | Status | Evidence / remaining action |
| --- | --- | --- | --- |
| 11.1 | Test unauthorized API access. | PASS | auth.middleware.security.test.ts, auth routes and policy tests exercise unauthorized access. |
| 11.2 | Test Admin, Manager, and Employee permissions separately. | PASS | Roles/policies test employee, manager and HR/admin outcomes separately; not an exhaustive endpoint matrix. |
| 11.3 | Test SQL injection and NoSQL injection. | PARTIAL | Parameterized query implementation reviewed; no comprehensive adversarial SQL injection suite. NoSQL is not applicable. |
| 11.4 | Test XSS vulnerabilities. | FIXED | Browser regression injects stored img-onerror and script payloads into a letter and verifies literal text rendering, no executable elements, and no side effects. Broader dynamic scanning remains under 11.9. |
| 11.5 | Test CSRF protection when using cookie-based authentication. | PASS | auth.routes.security.test.ts checks untrusted origins for cookie session mutations. |
| 11.6 | Test file upload restrictions. | N/A | No upload functionality to test. |
| 11.7 | Test rate limiting. | PASS | Existing middleware tests plus new independent-window, exact-boundary and production-bypass regressions. |
| 11.8 | Test access to other users' records. | PASS | Review/policy/analytics tests cover cross-user denial; full coverage across all resources remains under 1.7. |
| 11.9 | Perform regular vulnerability scans using OWASP ZAP or similar tools. | MISSING | No scheduled authenticated OWASP ZAP scan configured; needs an authorized staging target and test accounts. |
| 11.10 | Test security fixes before production deployment. | PASS | Production build, deterministic server suite and new session browser tests pass; CI runs before deployment. |

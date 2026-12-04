# Security Summary

**Reviewed Files**: 48
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Untrusted Email Link Base URL | `backend/src/controllers/auth.controller.js` | 24 | `resolveClientBaseUrl` accepted any `Origin` header beginning with `http`, allowing crafted verification or password-reset links if called outside the origin filter. | High | Fixed | Parsed `Origin` with `new URL()` and validated its normalized origin against `getAllowedOrigins()`, exact request `Host`/`X-Forwarded-Host`, or Cloud Run preview hosts before falling back to `CLIENT_URL`. |
| Cookie Cross-Site Host Check | `backend/src/utils/tokens.js` | 62 | `resolveCookieSecurity` checked `!origin.includes(host)` using substring matching, which could misclassify an origin containing the host string as part of a longer domain. | Medium | Fixed | Parsed `Origin` with `new URL()` and compared exact lowercased `parsed.host` against the primary request host header. |
| Board Element Payload Sanitization & Cap | `backend/src/controllers/board.controller.js` | 71 | `sanitizeElements` pushed client element objects directly into storage without stripping unallowed keys, and `createUserBoard` did not enforce the 5,000-element limit before creating documents. | Medium | Fixed | Added `sanitizeSingleElement` to build clean objects with allowlisted, type-checked properties per element type (and capped stroke points) and enforced the 5,000-element cap in `createUserBoard`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `backend/src/config/env.js` | Database URIs, email credentials, and JWT signing secrets are loaded exclusively from server-side `process.env` and never bundled into client code. |
| Authentication & Sessions | `backend/src/controllers/auth.controller.js`, `backend/src/middleware/auth.middleware.js` | Passwords use `bcryptjs` hashing, sessions use `HttpOnly` signed access/refresh JWT cookies with rotation and reuse revocation, and password resets/changes increment `tokenVersion`. |
| Board & User Access Control | `backend/src/controllers/board.controller.js`, `backend/src/routes/board.routes.js` | Every `/api/boards/*` and `/api/users/*` route requires an authenticated, email-verified user and verifies `board.userId` ownership on reads, saves, renames, duplicates, and deletes. |
| Injection & Path Guardrails | `backend/src/controllers/board.controller.js`, `src/utils/exportSVG.js` | Board IDs are restricted to alphanumeric/hyphen/underscore characters, search filters escape regex metacharacters, and SVG text/attributes are XML-escaped. |
| Dependency Security | `package.json`, `backend/package.json` | Production dependency trees passed `npm audit --omit=dev` cleanly with 0 known vulnerabilities. |

## PoC Verification

### 1. Untrusted Origin Spoofing in Password-Reset Links

#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Origin Base URL Resolution |
| Impact | High |
| Affected File | `backend/src/controllers/auth.controller.js:24` |
| Test Scenario | Sending a password-reset or verification request with `Origin: https://evil-phish.example` while `Host` is `localhost:3000`. |

#### How It Was Fixed
`resolveClientBaseUrl` now parses the incoming `Origin` header with `new URL()`, verifies `http:`/`https:`, and only uses it when it matches `getAllowedOrigins()`, the exact request `Host`/`X-Forwarded-Host`, or a `https://*.run.app` preview origin. Otherwise it falls back to `getClientUrl()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with `Origin: https://evil-phish.example` reaches API middleware `verifyCsrfOrigin` (`auth.middleware.js:84`) | Blocked immediately with HTTP `403` (`CSRF_ORIGIN_MISMATCH`) |
| 2 | Direct call to `resolveClientBaseUrl(req)` (`auth.controller.js:24`) parses URL host `evil-phish.example` | Not in `allowed`, `matchesHost` is `false`, Cloud Run regex is `false` |
| 3 | Fallback branch executes (`auth.controller.js:50`) | **Handled Safely** — returns configured `CLIENT_URL` |

#### Conclusion
**Fix Verified** - Password-reset and verification email links cannot be redirected to an attacker-controlled domain.

---

### 2. Cross-Site Cookie Host Substring Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Substring Host Comparison in Cookie Policy |
| Impact | Medium |
| Affected File | `backend/src/utils/tokens.js:62` |
| Test Scenario | Request carrying `Origin: https://evil-app.example.com` with `Host: app.example.com`. |

#### How It Was Fixed
`resolveCookieSecurity` extracts `new URL(origin).host.toLowerCase()` and compares it strictly for equality against the primary `Host` header instead of using substring `.includes()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `resolveCookieSecurity(req)` parses `originHost` (`tokens.js:77`) | `originHost` evaluates cleanly or fails parsing safely |
| 2 | Strict inequality `originHost !== primaryHost` (`tokens.js:93`) runs | Recognizes host mismatch reliably |
| 3 | Cookie attributes returned (`tokens.js:96`) | **Handled Safely** — applies `sameSite: 'none'; partitioned: true` over HTTPS without substring bypass |

#### Conclusion
**Fix Verified** - Substring domain names can no longer spoof same-site origin classification during cookie emission.

---

### 3. Unfiltered Board Element Objects & Missing Creation Cap

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized Mixed Element Storage & Missing Array Cap |
| Impact | Medium |
| Affected File | `backend/src/controllers/board.controller.js:95, 233` |
| Test Scenario | Sending `POST /api/boards` with 5,001 elements or an element containing extra injected fields (`injectedField`, `isNew`, `__proto__`). |

#### How It Was Fixed
`createUserBoard` validates that `elements` is an array of at most 5,000 items (`400 TOO_MANY_ELEMENTS`), and `sanitizeSingleElement` builds fresh allowlisted objects with validated coordinates, colors, stroke widths, text formatting, and capped pencil point arrays.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/boards` with 5,001 elements reaches `createUserBoard` (`board.controller.js:240`) | Returns `400 TOO_MANY_ELEMENTS` before database write |
| 2 | `POST /api/boards` with extra keys enters `sanitizeSingleElement` (`board.controller.js:95`) | Constructs clean allowlisted object (`board.controller.js:173`) |
| 3 | Response and stored document inspected | **Handled Safely** — `injectedField` and `isNew` stripped; `Object.prototype` untouched |

#### Conclusion
**Fix Verified** - Oversized board payloads are rejected on creation and stored drawing elements only persist validated, allowlisted geometry and styling fields.

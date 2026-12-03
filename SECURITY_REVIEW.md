# EventNest — Application Security Review (`GC-028`)

**Review Date:** 2026-12-02  
**Scope:** Express API (`server/src`), React SPA (`client/src`), MongoDB Atlas schemas, Cloudinary media pipeline, Email/OTP workflows, and dependency tree.

---

## 1. Security Controls Verified

| Domain | Implemented Control | Key Files |
| :--- | :--- | :--- |
| **Authentication & Sessions** | Short-lived JWT access tokens in memory (`sid`-bound to active `Session` record); opaque SHA-256 hashed refresh tokens in `HttpOnly`, `SameSite=Lax` cookies; atomic single-use rotation with 5s race grace window and family replay revocation. | `authService.js`, `authMiddleware.js`, `api.js` |
| **Authorization (RBAC & Scope)** | Deny-by-default capability & ownership checks via `authorizationService.js` and `ownershipMiddleware.js`. Real-time enforcement of `Club.status`, `Club.validUntil`, `ClubMembership.expiresAt`, `assignedEvents`, and `Event.teamAssignments`. | `authorizationService.js`, `ownershipMiddleware.js` |
| **Password Recovery & Email OTP** | CSPRNG 6-digit OTPs (`crypto.randomInt`), purpose-bound HMAC-SHA256 digests (`OTP_SECRET`), 5-min expiry, 5-attempt lockout, 60s resend cooldown, IP & account rate limiters, atomic `findOneAndUpdate` OTP & reset-token consumption, full session revocation. | `authController.js`, `rateLimiter.js` |
| **Invitation Security** | SHA-256 hashed single-use 48-hour tokens, partial unique pending index, MongoDB transaction on acceptance, inviter authority re-check, verified/active account check, student role preservation. | `OrganizerInvitation.js`, `invitationController.js` |
| **Media Upload & Ownership** | Multer memory buffer + magic-byte & header dimension validation (JPEG/PNG/WebP), 2MB logo / 5MB poster / 5-photo gallery limits, `mediaUploadLimiter`, `MediaAsset` ownership binding, reference protection (`409`), safe post-save cleanup. | `cloudinaryService.js`, `mediaController.js`, `MediaAsset.js` |
| **NoSQL & Regex Injection** | Recursive stripping of `$`-prefixed and `.`-containing keys in `req.body`/`query`/`params`; `escapeRegex()` applied across all `$regex` search filters (`eventController.js`, `clubController.js`, `adminController.js`, `registrationController.js`). | `app.js`, `utils/regex.js` |
| **CSRF, Headers & CORS** | `helmet()` security headers; `verifyCsrfHeader` (`X-Requested-With` / `X-Client-App: EventNest`) on state-changing `/api/v1` endpoints; explicit `CORS_ALLOWED_ORIGINS` allowlist (no wildcard with credentials). | `app.js`, `csrfMiddleware.js` |
| **QR Tickets & CSV Export** | `crypto.timingSafeEqual` HMAC-SHA256 signature verification, `ticketVersion` rotation on re-registration; spreadsheet formula-injection neutralization (`'=` prefixing) on CSV exports. | `registrationController.js` |
| **Audit & Data Privacy** | Sanitized `AuditLog` & `EmailDeliveryLog` (zero OTPs, tokens, or passwords logged); `GET /clubs/:id/members` protected by auth + scoped RBAC; `User` secrets marked `select: false`. | `AuditLog.js`, `EmailDeliveryLog.js`, `clubController.js` |

---

## 2. Dependency Security Audit (`npm audit --omit=dev`)

Executed on 2026-12-02 without modifying lockfiles:
- **Critical:** `0`
- **High:** `2`
- **Moderate:** `1`
- **Low:** `0`
- **Total:** `3`

**Assessment:** Zero critical vulnerabilities. Existing moderate/high advisories are in transitive packages (e.g., `multer` / `nodemailer` / `html5-qrcode` sub-dependencies) and should be evaluated before major version bumps rather than applying breaking updates automatically.

---

## 3. Operational Recommendations

1. **Production Environment Secrets:** Ensure `JWT_ACCESS_SECRET`, `OTP_SECRET`, `QR_SIGNING_SECRET`, `MONGO_URI`, `SMTP_PASS`, and `CLOUDINARY_API_SECRET` are stored exclusively in Render/hosting secret managers (never committed).
2. **Orphaned Asset Sweep:** `MediaAsset` marks failed post-update Cloudinary deletions as `ORPHANED` so an admin maintenance job can retry cleanup without impacting users.
3. **Production Deployment Proxy:** Keep Vercel `/api/:path*` rewrite active so `HttpOnly` refresh cookies remain first-party (`SameSite=Lax`).

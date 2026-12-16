# EventNest — Production Deployment & Network Testing Guide (`GC-027`)

---

## 1. Production Architecture

| Layer | Platform | Key Configuration |
| :--- | :--- | :--- |
| **Frontend SPA** | Vercel | Root: `client` · Build: `npm run build` · Output: `dist` · Rewrites in `client/vercel.json` |
| **Backend API** | Render (Node.js 20+) | Root: `server` · Start: `npm start` (`node src/server.js`) · Health: `GET /api/v1/health` |
| **Database** | MongoDB Atlas | Replica set required for ACID transactions (`dbName: 'eventnext'`) |
| **Media CDN** | Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| **Email** | Gmail SMTP (STARTTLS) | `EMAIL_MODE=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, Gmail App Password |

---

## 2. Same-Origin Cookie & CORS Strategy (Vercel + Render)

- `client/vercel.json` proxies `/api/:path*` directly to your Render backend URL (`https://eventnest-api.onrender.com/api/:path*` — **update this destination in `client/vercel.json` to match your actual Render service URL before deploying**) and rewrites all other routes to `/index.html` for SPA direct URL navigation.
- Because the browser talks to `https://<your-vercel-app>.vercel.app/api/v1/...`, `HttpOnly` `refreshToken` cookies remain **same-origin** (`SameSite=Lax`, `Secure=true` in production).
- In Render, set:
  - `NODE_ENV=production`
  - `CLIENT_URL=https://<your-vercel-app>.vercel.app`
  - `CORS_ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`
  - `app.set('trust proxy', 1)` is already enabled in `server/src/app.js` for Render's reverse proxy & `express-rate-limit`.

---

## 3. SMTP & Cloud Hosting Notes

- Gmail SMTP (`smtp.gmail.com:587` STARTTLS) is verified working locally (`npm --prefix server run verify:smtp`).
- **Hosting Port Notice:** Some free-tier cloud providers restrict outbound port `587`/`465`. After deploying to Render, verify `POST /auth/forgot-password` or run `npm run verify:smtp` in the Render shell. If outbound SMTP is blocked by the hosting tier, configure a supported HTTP-based transactional email provider (such as Resend, SendGrid API, or Brevo API) upon explicit authorization.

---

## 4. Windows Local-Network & Mobile Camera Testing (`EN-006`)

1. Start both servers on your Windows machine:
   ```bash
   npm run --prefix d:\EventNest\server dev
   npm run --prefix d:\EventNest\client dev
   ```
2. Find your laptop's LAN IPv4 address (`ipconfig`, e.g., `192.168.1.42`).
3. Ensure Windows Firewall allows inbound TCP on port `5173` (Vite dev server listens on `0.0.0.0` via `host: true` and proxies `/api` to `http://localhost:5000`, so the phone never tries to call its own `localhost`!).
4. Open `http://<LAN_IP>:5173` on your phone browser. Login, refresh, and registrations work over same-origin Vite proxy.
5. **Mobile Camera QR Scanning (`GateScannerPage`):** Modern mobile browsers require **HTTPS** for `navigator.mediaDevices.getUserMedia` camera access on non-localhost origins. For local mobile camera testing, use an HTTPS tunnel (e.g., `ngrok http 5173` or `cloudflared tunnel --url http://localhost:5173`) or `@vitejs/plugin-basic-ssl`, and add the HTTPS origin to `CORS_ALLOWED_ORIGINS` if needed. In production on Vercel, HTTPS is automatic.

---

## 5. MongoDB Atlas Database Access & Network Hardening (`QA-037`, `QA-038`)

> **Action Required by Owner:** Never use `atlasAdmin` or `0.0.0.0/0` in production. Follow this safe transition plan before removing existing access:

1. **Create Least-Privilege Database Users (Database Access → Add New Database User):**
   - **Production App User (`eventnest_prod_app`):** Grant custom/built-in role **`readWrite` on database `eventnext` ONLY** (never `atlasAdmin` or `readWriteAnyDatabase`).
   - **Development User (`eventnest_dev_app`):** Grant **`readWrite` on `eventnext`** (or a dedicated dev database) for local development.
   - **Integration Test User (`eventnest_ci_test`):** Grant **`readWrite` on `eventnext_integration_test` ONLY** so automated tests can never touch `eventnext`.
2. **Restrict Network Access (Network Access → IP Access List):**
   - Add your **Render outbound static IP addresses** (or VPC peering / PrivateLink if on Atlas M10+) and your **developer office/home IP** (`/32`).
   - Only after verifying both Render and local dev connect cleanly, **remove `0.0.0.0/0`**.
3. **Safe Credential Transition Plan:**
   - Create the new `eventnest_prod_app` user first → update `MONGO_URI` in Render and `server/.env` → verify `/api/v1/health` and `test:integration` pass → **only then** delete or downgrade the legacy `atlasAdmin` user.
4. **Backups & Credential Rotation:**
   - Enable Atlas Continuous Cloud Backup / Scheduled Snapshots on the production cluster.
   - If any `.env` or secret is ever exposed, immediately rotate `MONGO_URI` password, `JWT_ACCESS_SECRET`, `QR_SIGNING_SECRET`, `OTP_SECRET`, `SMTP_PASS`, and `CLOUDINARY_API_SECRET`, and revoke active `Session` documents.

---

## 6. Deployment & Rollback Procedure

1. **Pre-Deploy:** Run `npm --prefix server run test:unit`, `npm --prefix server run test:integration`, `npm --prefix client run lint`, and `npm --prefix client run build`.
2. **GitHub Actions CI Secrets (`.github/workflows/ci.yml`):**
   - Lint, unit tests, and frontend build run automatically on every `push` / `pull_request`.
   - Isolated integration tests run when `MONGO_TEST_URI` is configured in GitHub Repository Secrets (`MONGO_TEST_URI`, `JWT_ACCESS_SECRET`, `QR_SIGNING_SECRET`, `OTP_SECRET` — **never** use production `eventnext` credentials for `MONGO_TEST_URI`).
3. **Rollback:**
   - **Frontend (Vercel):** Instant rollback to the previous production deployment in Vercel Dashboard → Deployments → *Promote to Production*.
   - **Backend (Render):** Roll back to the previous commit/deploy in Render Dashboard → Events/Deploys → *Rollback*, or `git revert <commit>` and redeploy.
   - **Database:** Restore from MongoDB Atlas snapshot if a schema/data change requires recovery (never run `seed:demo` against production).

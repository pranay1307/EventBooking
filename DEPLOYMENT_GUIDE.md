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

- `client/vercel.json` proxies `/api/:path*` directly to your Render backend URL (`https://<your-render-service>.onrender.com/api/:path*`) and rewrites all other routes to `/index.html` for SPA direct URL navigation.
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

# EventNest — Manual Verification Checklist

Use this checklist to complete the remaining interactive browser, physical mobile, and live inbox checks that require a local Chrome session, physical phone camera, or Gmail inbox access.

---

## 1. Desktop Browser E2E & Console Check (`GC-025`)
1. Ensure backend (`npm --prefix server run dev`) and frontend (`npm --prefix client run dev`) are running.
2. Open `http://localhost:5173` in Chrome/Edge with DevTools Console & Network tabs open.
3. Verify:
   - Browser tab displays the EventNest SVG favicon (`/favicon.svg` -> `200`).
   - Zero `EventNext` strings, zero `"Demo Mode"`, zero placeholder contact details.
   - Zero React Router v7 future-flag warnings or uncaught console errors.
   - Guest homepage loads `/api/v1/events` and `/api/v1/clubs` cleanly; initial `/auth/refresh-token` guest check does not trigger duplicate requests or `409` errors.
4. On `/login`:
   - Submit wrong password -> email stays filled, password clears, visibility resets to hidden, password input receives focus, generic `"Invalid email or password."` appears.
   - Log in as Admin (`admin.dsw@kiet.edu`) -> redirects to `/admin/dashboard`.
   - Press `F5` (refresh) -> session restores with NO login form flash and NO `409` refresh conflict.
   - Switch between `/student/dashboard`, `/admin/dashboard`, `/admin/clubs`, `/admin/analytics`, `/admin/audit-logs`.
5. Test Club Head & Multi-Role workflow:
   - Appoint a verified Student as Club Head in `/admin/clubs`.
   - Log in as that Student -> verify Student capabilities remain active AND `Club Head` portal link appears (`/club-head/dashboard`).
   - Invite another verified student -> accept on `/student/profile` -> verify member appears in Club Head active team and can be scoped or revoked.
6. Test Cloudinary Media Upload (`GC-010`):
   - Upload Event Poster, Event Logo, and Gallery photos on Create/Edit Event, upload Club Logo in Club Management, and upload College Logo in Campus Settings -> reload page and verify all images persist and display on `/events/:id`.

## 2. Responsive & Tablet Digital Ticket Check (`GC-022`, `EN-013`)
1. Open `/student/tickets` in Chrome DevTools Device Toolbar.
2. Check viewports: `375px`, `430px`, `768px` (iPad Mini), `820px`, `1024px`, `1280px`, `1440px`.
3. Confirm at **768px**:
   - Single-column card stack, zero horizontal overflow.
   - QR code sits cleanly beside/above ticket metadata with quiet zone and zero overlap or clipped text.
4. Click **Print All Passes** -> verify print preview renders crisp, scannable QR codes.

## 3. Physical Mobile LAN & Camera QR Scan (`EN-006`)
1. Connect phone to same Wi-Fi as laptop and open `http://<LAPTOP_LAN_IP>:5173`.
2. Log in as Student -> verify login succeeds without CORS errors.
3. Over HTTPS (production Vercel or local HTTPS tunnel), open `/organizer/events/:id/scanner` as an Organizer or assigned Volunteer -> grant camera permission -> scan a valid student QR pass -> verify `"Check-in successful!"` and duplicate scan rejection (`409`).

## 4. Real Gmail Inbox Confirmation (`EN-010`, `EN-F012`)
1. Register a real test email (or trigger `/forgot-password` and Admin suspend/reactivate) with `EMAIL_MODE=smtp`.
2. Confirm 6-digit OTP email, invitation email, and suspension/reactivation emails arrive in the actual inbox with EventNest branding and clean formatting.

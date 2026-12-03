# Fleet Manager – React web frontend (MERN "M-E-R-N": this is the R)

Vite + React 18 + React Router + Axios. Talks to the Express/MongoDB backend from `fleet-management-system/backend` (same REST API as the mobile app). No backend code is included.

## Run
```
npm install
# backend must be running on http://localhost:5000
npm run dev            # http://localhost:5173 (Vite proxies /api and /uploads to :5000)
npm run build          # production build in dist/ ; set VITE_API_URL=https://your-api-host first
```
Log in with the seeded Super Admin (`npm run seed` in the backend), set fuel/electricity prices in Settings, approve users in Users & Approvals.

## Screens (role-based menu)
Dashboard (admin + driver), Trips (start/accept/end/cancel, assign), Live Tracking, Availability, Attendance, Leave & Weekly Off, Drivers, Vehicles, Vehicle/Driver Documents (renewal history), Fuel, EV Charging, Maintenance, Expenses, Leaderboard (monthly history), Reports (Excel + PowerPoint download), Alerts, Announcements, Notifications, Users & Approvals, Settings.

## Notes
- Background GPS only works in the Android app; the web app shows tracking data sent by drivers' phones (live / stale / disabled) and opens Google Maps by link.
- Trip actions use browser prompts for km/reason to keep the UI small.
- Theme colours and app name come from Super Admin settings.
- Not run end to end here (no network); run `npm install && npm run build` first to catch any typo.

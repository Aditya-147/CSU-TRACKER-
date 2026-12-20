# KLE Technological University – Activity Credit Portal (React)

This version replaces the original plain HTML frontend with a React + Vite frontend. It keeps the original Node.js backend and JSON data store/API.

## Requirements
- Node.js 20.19+ (Node 22 or newer recommended)
- npm

## Run in development mode
Open this project folder in VS Code. Use two terminals:

**Terminal 1 – backend**
```bash
npm run server
```
The backend runs at http://localhost:3000.

**Terminal 2 – React frontend**
```bash
npm install
npm run dev
```
Open the Vite URL shown in the terminal (normally http://localhost:5173).

The Vite development server forwards `/api` requests to the backend on port 3000.

**Windows PowerShell note:** If PowerShell blocks `npm.ps1`, use `npm.cmd` instead (for example, `npm.cmd install`, `npm.cmd run server`, and `npm.cmd run dev`). Run each command from this project folder, the one containing `package.json`.

## Build and run as one server
```bash
npm install
npm run build
npm start
```
Then open http://localhost:3000. The backend serves the compiled React app from `dist`.

## First run, accounts and passwords
There are **no default or shared passwords** and no credential files in the project.

- On the very first start (empty `data/`), the server creates a few **demo accounts with random passwords** and prints them once in the console. Every account must change its temporary password at first login.
- To load your real student/advisor data, put your own `data/db.json` in place (keep it **outside Git / the shared ZIP**) and run:
  ```bash
  npm run reset-passwords
  ```
  This gives every account a new random one-time password and writes them to `data/new-passwords.csv` (local only – hand out securely, then delete). Run it once to rotate any password that was ever shared.
- Or regenerate from the counselling list (needs `pip install python-docx`; this resets appeals, events and notifications):
  ```bash
  python3 seed_from_counselling.py Councelling_Data_III_CSE_students_.docx
  ```
- The HOD can create / edit / deactivate accounts, reset passwords and reassign advisors from **Manage Accounts**.

Students log in with their SRN; advisors and the HOD log in with their email.

## Security model (server-side)
- **Authentication:** login sets a signed, `HttpOnly`, `SameSite=Strict` session cookie (8 h expiry, sliding). Logout and password change invalidate old sessions. The browser stores no user id.
- **Authorization:** every API call checks the session and role. Students see only their own records; Faculty Advisors only their assigned students and appeals; HOD-only actions (final approval, accounts, audit) are rejected for everyone else, even when the API is called directly.
- **Credit rules:** slabs, semester/group/degree caps, duplicate titles and the final awarded credit are computed in `policy.js` on the server. The frontend checks are only early feedback.
- **Atomic approvals:** the HOD decision, credit award, credit history, notification and audit entry are saved in one operation (all or nothing). Re-sending an approval never awards credits twice.
- **Files:** max 5 files, 500 KB each; PDF, PNG/JPG/GIF/WEBP or Word `.docx` only (checked by real file content, not just extension). Filenames are sanitised, files are stored under `data/files` (never in a public folder) and can be opened only by people allowed to see the appeal.
- **History:** `Audit History` and `Credit History` (HOD → *Audit & Credit History*) are append-only; no API can edit or delete entries.
- **Notifications:** created only by the server, delivered only to their recipient, with read/unread tracking.
- Login attempts are rate-limited; cross-site requests are rejected.

Set `COOKIE_SECURE=1` (and serve over HTTPS) and a fixed `SESSION_SECRET` in production.

## Official CSU PDF
Place the official file at `public/csu-official.pdf`. Until it exists the “Official CSU PDF” link is hidden and `/api/csu-pdf` returns a clear 404.

## Data storage and backups
`data/db.json` is a JSON file – fine for a prototype / controlled testing, **not** for real multi-user production. The server keeps rolling backups in `data/backups/` (at most one every 10 minutes, last 30 kept). Before real deployment, move to PostgreSQL or MySQL (transactions, constraints, backups).

## Project hygiene
`node_modules/`, `dist/`, `data/` and credential files are excluded via `.gitignore`. Reinstall with `npm install` (uses `package.json` + `package-lock.json`).

## Code layout
```
server.js                  Node API: sessions, role checks, atomic workflows, JSON store
policy.js                  Official credit rules + file validation (server side)
scripts/reset-passwords.js Rotate all passwords
src/App.jsx                shell: state, data loading, actions, layout
src/hooks.js               useToast, useForm, useIdleLogout, useLiveCollections, useNotifPopups, useZeroAlerts
src/PortalContext.js       shared data/actions for the role views
src/constants.js           credit groups, API helpers, award() rules, shared helpers
src/views/                 StudentViews, FaViews, HodViews, SharedViews (events, settings)
src/components/            Common (StatTile, FilePicker, ...), AppealTable, Modals, LoginPage, Icons
```

## Main features
- Role-based Student, Faculty Advisor and HOD navigation
- Student credit dashboard and appeal submission
- Supporting file upload (up to 5 files, 500 KB each; PDF, image or Word .docx) and document preview
- Faculty review, forwarding and rejection with reason
- HOD final approval/rejection and credit award (atomic, with credit history)
- Filters for advisor / HOD review lists, student credit dashboard (earned / pending / rejected / remaining)
- HOD account, advisor-assignment and event administration (edit / archive) with audit history
- Student list, events, notifications and password change

Keep the `data` folder alongside `server.js`.

# Changes made from the "Updated Website Review"

| # | Review point | What was done |
|---|---|---|
| 1 | Backend authentication | Signed HttpOnly session cookie, 8 h expiry, `/api/logout`, `/api/me`; sessionStorage user-id removed; sessions invalidated on password change / deactivation; login rate limit |
| 2 | Role enforcement | Every API route checks session + role + ownership; generic write routes (`PUT/PATCH/DELETE /api/doc`, `POST /api/col`) removed; `/api/hash` removed |
| 3 | Exposed credentials | `LOGIN_CREDENTIALS.csv`, counselling `.docx`, real `data/` removed from the package; no default password; random one-time passwords + forced change; `npm run reset-passwords`; `.gitignore` |
| 4 | Credit rules frontend-only | New `policy.js`: slabs, caps, duplicates, final award computed on the server (frontend `award()` removed) |
| 5 | Approval + credit not atomic | `POST /api/appeals/:id/decision` does decision + credit + ledger + notification + audit in one all-or-nothing write |
| 6 | Duplicate / repeated approvals | Server duplicate-title check; already-approved appeal returns safely without a second award; duplicate registration check |
| 7 | Credit history | New append-only `ledger` (student, appeal, amount, action, user, reason, balance); HOD *Credit history* view |
| 8 | Upload validation | Server checks count, size, real file type (magic bytes), safe names, access on download; SVG no longer accepted |
| 9 | Notifications | Server-created only, recipient-filtered, `read` flag + mark-all-read; zero-credit alerts generated server-side (once/day) |
| 10 | Audit history | Append-only `audit` collection; HOD *Audit & Credit History* tab |
| 11 | User / event admin | HOD *Manage Accounts* (create, edit, deactivate/activate, reset password, reassign advisor); events can be edited / archived / deleted |
| 12 | JSON database | Rolling backups in `data/backups`; migration plan documented in README (still JSON – prototype only) |
| S1 | README upload limit | Corrected to 500 KB |
| S2 | CSU PDF | Link shown only when `public/csu-official.pdf` exists |
| S3 | node_modules | Excluded from package / Git |
| S4 | Loading / success / error | Busy states on submit, approve/reject, event publish, password; green / red toasts |
| S5 | Student dashboard | Earned / pending / rejected credits + remaining degree, semester and per-group limits |
| S6 | Advisor / HOD filters | Search, status (default: pending) and semester filters; student search on advisor roster |

## Still to do by you
- Verify the slabs/caps in `policy.js` against the latest official CSU policy.
- Add the official PDF at `public/csu-official.pdf`.
- Run `npm run reset-passwords` on your real `data/db.json` (rotates the old shared password).
- Move to PostgreSQL / MySQL and add HTTPS before using real student data.

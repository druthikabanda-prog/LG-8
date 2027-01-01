# Testing & Verification Report — CampusPlace

**Project Location**: `C:\Users\DRUTHI\OneDrive\Desktop\CAMPUS_MANAGEMENT`  
**Target MongoDB Database**: `CollegePlacementDB`  
**SQLite Register**: `backend/sqlite/placement_register.sqlite`

---

## 1. Automated End-to-End API Smoke Tests — **28 / 28 PASSED**

Executed via an isolated test runner using real **Express + Mongoose (`CollegePlacementDB` on `mongodb-memory-server`) + SQLite** so existing local databases were left untouched.

| # | Test Case | Result |
| :--- | :--- | :--- |
| 1 | `GET /health` reports both MongoDB and SQLite connected | PASS |
| 2 | `POST /auth/register` blocks self-assigning `admin` role (`403`) | PASS |
| 3 | `POST /auth/register` creates new student (`201`) | PASS |
| 4 | `POST /auth/register` rejects duplicate email (`409`) | PASS |
| 5 | `POST /auth/login` rejects incorrect password (`401`) | PASS |
| 6 | `GET /students/me` rejects invalid JWT (`401`) | PASS |
| 7 | `GET /admin/users` denies `student` role (`403`) | PASS |
| 8 | Admin creates placement officer & toggles user active status | PASS |
| 9 | `POST /students/me/resume` rejects spoofed non-PDF file (`400`) | PASS |
| 10 | `POST /students/me/resume` accepts valid PDF & allows owner download | PASS |
| 11 | `GET /students/:id/resume` blocks unauthorized student (`403`) | PASS |
| 12 | Pending company cannot post jobs (`403`) | PASS |
| 13 | Approved company posts job & officer approves it | PASS |
| 14 | Ineligible student receives all failure reasons (`400`) | PASS |
| 15 | Unverified student rejected until officer verifies profile | PASS |
| 16 | Verified eligible student applies (`201`) & duplicate blocked (`409`) | PASS |
| 17 | Owning company downloads applicant resume & updates status to `selected` | PASS |
| 18 | Unrelated company cannot update another company application (`403`) | PASS |
| 19 | SQLite `/drives` full CRUD + `LEFT JOIN` activity logs (public read strips `activities` & `created_by`; authenticated officer read returns joined logs) | PASS |
| 20 | `GET /reports/summary` & streamed CSV export return valid data | PASS |
| 21 | `GET /reports/public-overview` returns lightweight counters | PASS |
| 22 | `GET /drives` strips internal fields (`created_by`, `notes`) for public callers | PASS |
| 23 | `GET /drives/activity/logs` rejects non-numeric `driveId` (`400`) | PASS |
| 24 | `PUT /jobs/:id` blocks `resubmit: false` bypass on approved job | PASS |
| 25 | Historical application `resumeSnapshot` survives student re-upload | PASS |
| 26 | `GET /jobs?eligibleOnly=true` returns accurate pagination metadata | PASS |
| 27 | `POST /auth/change-password` rotates JWT & invalidates old token; `POST /auth/logout` revokes session | PASS |
| 28 | Student can withdraw an `applied` application | PASS |

---

## 2. Frontend Static Hygiene & CSP Audit — **0 Issues**

Scanned all **22** files under `frontend/` (`.html`, `.css`, `.js`, `.svg`):
- Legacy navy/royal-blue hex literals: **0**
- Emojis in UI source: **0**
- Inline `<script>` blocks (Helmet CSP `script-src 'self'` compliant): **0**
- Native `confirm()` calls (replaced with styled `UI.confirmModal()`): **0**

---

## 3. Live MongoDB Atlas Verification — **PASSED**

Executed `npm run verify:db` (`backend/scripts/verify_atlas.js`) against the live **MongoDB Atlas** cluster (`CollegePlacementDB`) and local **SQLite**:

```text
[PASS] SQLite connected (3 drives, 31 activity logs)
[PASS] MongoDB connected to database: CollegePlacementDB
[PASS] Unique indexes verified on users.email and students.rollNumber
[PASS] Synthetic user saved to users collection with bcrypt password hash
[PASS] Credential verification passed (valid accepted, invalid rejected)
[PASS] Duplicate email rejected with MongoDB error 11000
[PASS] Confirmed document in CollegePlacementDB.users (id: 6b338d22d804c492a532f63e, role: student)
[INFO] Cleaned up synthetic test record (--keep to leave it for manual Atlas UI inspection)

ALL LIVE DATABASE VERIFICATION CHECKS PASSED!
```

> **Security Reminder**: Because database passwords were shared during setup, rotate the MongoDB Atlas user password in **Database Access** and update `backend/.env` privately after finishing your demo.

---

## 4. Existing SQLite Database Check (Preserved Untouched)
- `drives`: **3** existing records preserved.
- `activity`: **30** existing records preserved.
- Note: Project folder resides under `OneDrive\Desktop`, which can occasionally lock SQLite `-wal`/`-shm` files during syncing; consider pausing OneDrive sync or moving the project outside OneDrive during heavy testing.

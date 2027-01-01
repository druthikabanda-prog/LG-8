# College Placement Management System (CampusPlace)

A full-stack **College Placement Management System** redesigned with a **Luxury Editorial** interface (`Playfair Display` + `Manrope`, Ivory `#FAF8F3`, Ink `#1C1C1C`, Muted Gold `#A68B55`, Secondary `#EAE4D8`, Surface `#FFFFFF`) while preserving **100%** of the original academic technology stack:

**HTML, CSS, JavaScript · Node.js · Express.js · MongoDB Atlas (`CollegePlacementDB`) · SQLite (`sqlite3`) · Mongoose · JWT · bcryptjs · Multer · `fs` · Node.js Streams · REST APIs · Postman**

---

## Pages & Role Portals

- **Public Portal** (`/index.html`) — Live database summary, system architecture index, role overview, SQLite placement drives, and approved job listings.
- **Sign In** (`/login.html`) — Editorial split sign-in with show/hide password toggle and real MongoDB credential verification.
- **Register** (`/register.html`) — Student and Company registration tabs with password confirmation and strict backend role enforcement.
- **Account Settings** (`/settings.html`) — Display name update, password change (rotates server-side `tokenVersion`), and "Sign Out Everywhere" session revocation.
- **Administrator Portal** (`/dashboards/admin.html`) — Executive analytics, user/officer provisioning, account activation control, student/company/job governance, SQLite drives & audit logs, streamed CSV exports.
- **Placement Officer Portal** (`/dashboards/officer.html`) — Student verification with notes, company/job approvals with review modal & notes, application review & status updates, SQLite drive CRUD, filtered audit logs, CSV exports (`selected`, `shortlisted`, `rejected`, `all`).
- **Recruiter (Company) Portal** (`/dashboards/company.html`) — Company profile, job creation & editing (resubmits for officer review), applicant dossiers with cover note/timeline/links, custom status notes, authorized PDF resume downloads.
- **Student Portal** (`/dashboards/student.html`) — Overview, job search/filter/sort/pagination (`branch`, `minPackage`, `workMode`, `eligibleOnly`), detailed eligibility checklist modal, duplicate-safe apply, application timeline & withdrawal, academic profile (including LinkedIn & GitHub), PDF resume upload/download, drive schedule.

---

## Original Features Preserved vs. Improvements Implemented

### Preserved
- All 10 academic backend modules (A–J), MongoDB/Mongoose collections (`users`, `students`, `companies`, `jobs`, `applications`), SQLite register (`drives`, `activity` with FK + `CHECK` constraints + `LEFT JOIN`), JWT + bcryptjs RBAC, Multer PDF magic-byte validation, private resume streaming outside `public/`, and cursor-streamed CSV exports with formula-injection neutralization.

### Security, Bugfix & Feature Improvements
- **Database standardization**: Configured `MONGODB_DB_NAME=CollegePlacementDB` in `config/env.js` & `config/db.js`, added `backend/scripts/verify_atlas.js` (`npm run verify:db`).
- **True JWT session revocation**: Added `tokenVersion` on `User` checked on every request and incremented on logout and password change (`POST /api/auth/change-password`, `PUT /api/auth/me`).
- **Resume snapshot preservation**: Re-uploading a PDF resume no longer deletes earlier PDFs referenced by submitted `Application.resumeSnapshot` records.
- **Job re-approval bypass closed**: Removed `req.body.resubmit !== false` bypass in `PUT /api/jobs/:id`; editing an approved or rejected job resets it to `pending`. Companies can no longer force-delete jobs with existing applications.
- **Accurate `eligibleOnly` pagination**: Evaluates eligibility before slicing pages so `meta.total` and `totalPages` match returned records.
- **Status transition guards & withdrawal**: Companies cannot revert `selected`/`rejected` records; students can withdraw `applied` applications via `PATCH /api/applications/:id/withdraw`.
- **Tightened API privacy & validation**: Public `GET /api/drives` strips `created_by`, `notes`, and `mongo_company_id`; `GET /api/drives/:id` hides internal `activities` from unauthenticated callers; `GET /api/jobs/:id/eligibility` blocks unapproved jobs for students; `isURL()` restricts to `http`/`https`; query ObjectIds and `driveId` validated; lightweight `getPublicOverviewMetrics()` replaces heavy 15-query summary on landing page; CSV stream closes cursor on client abort; CSP removes `'unsafe-inline'` scripts.
- **Luxury Editorial UI**: Complete redesign using `Playfair Display` + `Manrope`, exact mandated palette, crisp geometric SVG icon library, zero emojis, zero legacy blue/neon styles, zero inline scripts, zero native `confirm()` calls, URL-hash dashboard routing, accessible modals (`Escape` + focus return), full pagination & filters across dashboards, and dedicated `/settings.html`.

---

## Setup & Execution

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure `backend/.env`
Copy `backend/.env.example` to `backend/.env` (ignored by Git) and fill in your private credentials:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/CollegePlacementDB?retryWrites=true&w=majority
MONGODB_DB_NAME=CollegePlacementDB
JWT_SECRET=<generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
```
> **Important**: Never commit `backend/.env` or share real passwords. Ensure line 1 of `.env` contains no stray URI text.

### 3. Verify Live MongoDB Atlas + SQLite Connectivity
```bash
npm run verify:db
```
Verifies SQLite tables, connects to `CollegePlacementDB`, confirms unique indexes, saves a synthetic student into `users` with a bcrypt hash, verifies duplicate rejection (`11000`) and password matching, and cleans up the synthetic record (use `node scripts/verify_atlas.js --keep` to inspect it in Atlas UI).

### 4. Start Server
```bash
# Live MongoDB Atlas + SQLite
npm run dev      # auto-reload
npm start        # standard

# Local embedded MongoDB preview (for UI preview without Atlas)
npm run dev:preview
```
Open `http://localhost:5000`.

### 5. Run Automated Smoke Tests
With the backend running and seeded:
```bash
npm run test:smoke
```

---

## Key REST API Reference

| Endpoint | Access | Purpose |
| :--- | :--- | :--- |
| `GET /api/health` | Public | MongoDB & SQLite connectivity status |
| `GET /api/reports/public-overview` | Public | Lightweight landing-page counters |
| `POST /api/auth/register` | Public | Register Student (`403` on privileged role tampering) |
| `POST /api/auth/login` | Public | Authenticate against MongoDB `users` & issue JWT |
| `POST /api/auth/logout` | Auth | Revoke active JWT sessions (`tokenVersion++`) |
| `GET /api/auth/me` · `PUT /api/auth/me` | Auth | Retrieve or update account display name |
| `POST /api/auth/change-password` | Auth | Verify current password, update hash, rotate JWT |
| `GET /api/admin/stats` · `/users` · `POST /officers` · `PATCH /users/:id/status` | Admin | System metrics, user & officer management |
| `GET /api/students/me` · `PUT /me` · `POST /me/resume` · `GET /me/resume` | Student | Profile & private PDF resume |
| `GET /api/students` · `GET /:id` · `GET /:id/resume` · `PATCH /:id/verify` | Authorized | Directory, download, officer/admin verification |
| `POST /api/companies/register` · `GET /me` · `PUT /me` · `GET /` · `PATCH /:id/approve` | Public / Role | Company onboarding, profile & approval |
| `GET /api/jobs` · `GET /:id` · `GET /:id/eligibility` · `POST /` · `PUT /:id` · `DELETE /:id` · `PATCH /:id/approve` | Role-aware | Jobs CRUD, approval & 6-rule eligibility engine |
| `POST /api/jobs/:id/apply` | Student | Submit eligible application (`409` on duplicate) |
| `GET /api/applications/my` · `PATCH /:id/withdraw` | Student | Track status timeline & withdraw `applied` |
| `GET /api/applications` · `GET /:id/resume` · `PATCH /:id/status` | Authorized | Review applicants, download snapshot PDF, update status |
| `GET /api/drives` · `GET /:id` · `POST /` · `PUT /:id` · `DELETE /:id` · `GET /activity/logs` | Role-aware | SQLite Drive Register CRUD & `LEFT JOIN` logs |
| `GET /api/reports/summary` · `GET /api/reports/export?status=...` | Admin, Officer | Aggregated analytics & streamed CSV download |

---

## Additional Deliverables
- [DATABASE_ARCHITECTURE.md](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/DATABASE_ARCHITECTURE.md) — MongoDB & SQLite schemas, indexes, and workflow diagram.
- [TESTING_REPORT.md](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/TESTING_REPORT.md) — Exact smoke test, security hygiene, and Atlas verification status.
- [Postman Collection](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/postman/College_Placement_Management_System.postman_collection.json) & Environment JSON.

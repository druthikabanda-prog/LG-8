# Database Architecture — CampusPlace

CampusPlace uses a **dual-database architecture** combining **MongoDB Atlas** (via Mongoose) for core recruitment documents with **SQLite** (via `sqlite3`) for the relational placement drive register and audit logs.

---

## 1. MongoDB Atlas (`CollegePlacementDB`)

Connection is configured via `MONGODB_URL` in `backend/.env` (never committed to Git). Defaults to `CollegePlacementDB` if no database name is included in the URL.

### Collections & Schemas

| Collection | Model | Purpose | Key Indexes & Constraints |
| :--- | :--- | :--- | :--- |
| `users` | [User.js](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/backend/models/User.js) | Authentication, role (`admin`, `officer`, `company`, `student`), active status, JWT `tokenVersion` | `email` (unique, lowercase), `role`, `isActive` |
| `students` | [Student.js](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/backend/models/Student.js) | Academic profile, skills, links (`linkedinUrl`, `githubUrl`), verification status, private PDF resume metadata | `user` (unique ref → `users`), `rollNumber` (unique uppercase), `{ branch, cgpa, passingYear }` |
| `companies` | [Company.js](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/backend/models/Company.js) | Recruiting company details, HR contact, approval status (`pending`, `approved`, `rejected`) | `user` (unique ref → `users`), `{ companyName, approvalStatus }` |
| `jobs` | [Job.js](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/backend/models/Job.js) | Job postings with embedded `eligibility` criteria (`minCgpa`, `maxActiveBacklogs`, `eligibleBranches`, `passingYears`, `requireVerifiedProfile`) | `company` (ref → `companies`), `{ isApproved, status, deadline }`, text index on `title`, `description`, `location` |
| `applications` | [Application.js](file:///C:/Users/DRUTHI/OneDrive/Desktop/CAMPUS_MANAGEMENT/backend/models/Application.js) | Student job applications, `statusHistory` timeline, immutable `resumeSnapshot` pointer | `{ student: 1, job: 1 }` (**unique** compound index preventing duplicates), `company`, `status`, `appliedAt` |

### Security & Integrity Highlights
- Passwords hashed with `bcryptjs` (12 salt rounds); `passwordHash` uses `select: false` and is stripped in `toJSON`.
- `tokenVersion` supports true server-side session revocation on logout and password change.
- Re-uploading a student PDF resume **preserves** any earlier PDF still referenced by `applications.resumeSnapshot.storedFilename`.
- Editing an `approved` or `rejected` job by its owning company always resets `status: 'pending'` and `isApproved: false` for officer re-approval (no bypass).

---

## 2. SQLite Relational Register (`backend/sqlite/placement_register.sqlite`)

Auto-initialized with `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`. All queries use **parameterized placeholders (`?`)**.

### Tables

| Table | Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| `drives` | `id`, `company_name`, `drive_title`, `drive_date`, `location`, `mode`, `package_lpa`, `eligible_branches`, `min_cgpa`, `max_slots`, `status`, `mongo_company_id`, `notes`, `created_by`, `created_at`, `updated_at` | `PRIMARY KEY AUTOINCREMENT`, `CHECK` constraints on `mode`, `status`, `package_lpa`, `min_cgpa`, `max_slots`; `idx_drives_status_date` |
| `activity` | `id`, `drive_id`, `actor_id`, `actor_role`, `actor_email`, `action_type`, `entity_type`, `entity_id`, `description`, `metadata`, `created_at` | `FOREIGN KEY (drive_id) REFERENCES drives(id) ON DELETE SET NULL`; `idx_activity_drive_id`, `idx_activity_created_at` |

### Cross-Table Operations
- `GET /api/drives` joins `drives LEFT JOIN activity` to compute `activity_count` per drive. Public callers automatically receive sanitized records without `created_by`, `notes`, or `mongo_company_id`.
- `GET /api/drives/activity/logs` joins `activity LEFT JOIN drives` for full audit trail inspection.

---

## 3. End-to-End Placement Workflow

```mermaid
flowchart LR
  A["Company Registration<br/>(users + companies: pending)"] --> B["Officer Approval<br/>(companies: approved)"]
  B --> C["Job Posting<br/>(jobs: pending)"]
  C --> D["Job Approval<br/>(jobs: approved)"]
  D --> E["Automatic Eligibility Check<br/>(6 backend rules)"]
  E --> F["Student Application<br/>(unique index + resumeSnapshot)"]
  F --> G["Review & Status Update<br/>(shortlisted / selected / rejected)"]
  G --> H["Student Timeline &<br/>Streamed CSV Reports"]
```

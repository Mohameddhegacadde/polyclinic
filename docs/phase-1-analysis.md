# Polyclinic Management System — Phase 1 Technical Analysis

Status: **for review, nothing implemented yet**. The database architecture in §5–§7 needs approval before any migration is written.

Legend used throughout: **[EXISTING]** = already in the project · **[PROPOSED]** = recommended addition/change · **[ISSUE]** = defect or risk found.

---

## 1. Current project architecture

### 1.1 Environment found

| Item | Finding |
|---|---|
| PHP | XAMPP PHP 8.6 (`C:\xampp\php`), not on PATH |
| Database server | **MariaDB 10.11** (XAMPP), not MySQL 8 |
| Database `polyclinic` | Exists, **empty** (no migrations run, SQL file not imported) |
| `vendor/`, `node_modules/` | **Not installed** (`composer install` / `pnpm install` needed) |
| Git | Not a git repository |
| `PROJECT_ANALYSIS.md` | Describes a different project ("Mahiigaan") with MUI/Mantine/Tailwind that are no longer in `package.json`. **Outdated, do not rely on it.** |

### 1.2 Backend [EXISTING]

Laravel 12 REST API, versioned under `/api/v1`, one route file per module.

```
app/
  Http/Controllers/Api/  BaseController (generic CRUD, trash, bulk ops, activity logging)
                         AuthController, UserController, RoleController, LogController,
                         OrganizationController, SettingsController
  Http/Middleware/       EnsureJsonResponse
  Models/                User, Role (extends Spatie Role + SoftDeletes), Organization, Settings
  Services/              CommonServices (slug), LocationService (IP geo), MailService
  Traits/                ApiFilterTrait (filter/search/sort/paginate), ApiResponseTrait
  Exceptions/Handler.php consistent JSON errors (incl. Spatie UnauthorizedException)
  Enums/                 UserStatus, UserType
routes/api/v1/           auth, users, roles, logs, organizations, settings
```

Packages: `laravel/sanctum` (Bearer tokens), `spatie/laravel-permission` (RBAC), `spatie/laravel-activitylog` (audit), `stevebauman/location`.

Conventions worth reusing:
- `BaseController` gives index/search/show/store/update/destroy/trashed/restore/forceDestroy/bulk* with activity logging. New CRUD modules (medicines, suppliers, categories…) can extend it.
- Response envelope `{ success, message, data, status_code }` via `ApiResponseTrait`.
- Query conventions: `filter[field]=`, `search_term` + `search_fields`, `sort_by`, `sort_direction`, `per_page`.
- Queue = database driver (mail is queued via `SendEmailJob`).

What does **not** exist: no Form Request classes, no API Resources, no Policies, no Events/Notifications, no `notifications` table, no tests beyond examples.

### 1.3 Frontend [EXISTING]

React 18 + TypeScript + Vite (`resources/js/src`, alias `@`), Redux Toolkit (auth, organization), TanStack Query, axios, react-router 6, sonner toasts.

The previous UI theme was **removed**. Only these remain:

| Present | Absent |
|---|---|
| `Login`, placeholder `Home`, `NotFound`, `Unauthorized` pages | Users, Roles, Settings, Logs, Trash **pages** |
| `AppShell` (bare header, no sidebar) | Sidebar component, layout, tables, forms, modals |
| `PrivateRoute` with permission check | Lock-screen route (it redirects to `/auth/lock-screen`, which doesn't exist) |
| `lib/sidebar.ts` permission-filtered menu config | Any rendering of that menu |
| `BaseApi<T>` service class + user/role/logs/organization services | |
| `usePermission` (`hasPermission/Any/All`) | |

So "existing users/roles/settings/trash/logs functionality" exists as **backend API + frontend service layer**, but has **no screens**. These will be rebuilt with the DreamPOS look.

---

## 2. Existing database (Laravel migrations) [EXISTING]

| Table | Purpose | Notes |
|---|---|---|
| `users` | Auth users | `name, email, password, user_type(admin/user), phone, address, profile_image, status(active/inactive/suspended), provider, fcm_token, …, soft deletes` |
| `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions` | Spatie RBAC | roles has soft deletes; teams disabled |
| `personal_access_tokens` | Sanctum tokens | |
| `activity_log` | Spatie audit log | `log_name, description, subject_*, causer_*, event, properties JSON, batch_uuid` |
| `organizations` | Single organisation profile | name, logos, contact, soft deletes |
| `settings` | Key/config store | `setting_type, name, slug (unique), details longText, status, is_global` |
| `sessions`, `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` | Framework | |

Seeded permissions: `view/create/edit/delete users`, `view/create/edit/delete roles`, `view/edit organizations`, `manage settings`, `view reports`, `view logs`, `view dashboard`, `view trash items`. One role `admin`, one user `admin@example.com`.

---

## 3. Authentication and RBAC [EXISTING] + issues

**How it works today**
1. SPA posts to `/api/v1/auth/admin/login` → Sanctum personal access token (all previous tokens revoked).
2. Token stored (localStorage/cookie via `storageUtil`) and sent as `Authorization: Bearer`.
3. `/auth/me` returns user + `roles` + `getAllPermissions()`; frontend gates routes/menu by permission **name**.
4. Backend gates routes with `->middleware('permission:…')` (Spatie).
5. Session lock implemented by adding a `locked` ability on the token.

**Issues found**

| # | Severity | Issue | Location |
|---|---|---|---|
| A1 | **High** | SPA uses `/auth/admin/login`, which rejects anyone whose `user_type ≠ admin`; `/auth/login` rejects admins. Receptionists/doctors/pharmacists cannot use the SPA unless made `user_type=admin`. | `services/auth.ts:21`, `AuthController.php:119,220` |
| A2 | **High** | `filter[<any column>]=` is not whitelisted → callers can filter on arbitrary columns (e.g. probe `password`, `reset_code`). Must be restricted to allowed fields before patient data goes in. | `ApiFilterTrait::applyDynamicCriteria` |
| A3 | High | Log routes have permission middleware **commented out** — any authenticated user can read all audit logs. | `routes/api/v1/logs.php` |
| A4 | Medium | `trashed()` passes `sort_by` unvalidated to `orderBy`. | `BaseController::trashed` |
| A5 | Medium | `GET /organizations/profile` is shadowed by `GET /organizations/{id}` (declared first). | `routes/api/v1/organizations.php` |
| A6 | Medium | `Settings` model fillable has `credential`, but the column is `details` → mass assignment silently drops it. | `app/Models/Settings.php` |
| A7 | Low | `User::role()` `belongsTo(Role)` and fillable `role_id`, but `users` has no `role_id` column (Spatie pivot is the source of truth). Dead/misleading. | `app/Models/User.php` |
| A8 | Low | `contains` case in operator switch missing `break` (falls into equals). | `ApiFilterTrait` |
| A9 | Low | Profile routes are registered twice (`api.php` and `auth.php`). | routes |
| A10 | Low | `login` response (non-admin) omits roles/permissions; frontend relies on `/me` refetch. | `AuthController::login` |

**Recommendation:** keep Sanctum + Spatie exactly as they are. Fix A1 by having **one login** for staff: all clinical staff are `user_type=user`, access is decided by Spatie roles/permissions, and `user_type=admin` remains a "super admin" flag. Fix A2–A6 in Phase 2 because they directly affect patient-data security.

---

## 4. DreamPOS template and integration approach

### 4.1 What the template is
`pharmacy-pos-dreampos template/html.zip` → **81 static HTML pages**, Bootstrap 5.3 + **jQuery 4** + DataTables + plugins (apexcharts, chartjs, select2, choices, flatpickr, daterangepicker, simplebar, slick, lucide & fontawesome icons). Compiled `style.css` (328 KB) + full SCSS sources; 6.6 MB of images.

Layout skeleton: `.main-wrapper` → `.header` (topbar, 50px) + `.sidebar#sidebar` (240px / 70px collapsed, dark `#081F1F`) + `.page-wrapper > .content`. Theme uses CSS variables (`--primary: #0F9291` teal, `--secondary: #FA9200`).

Directly relevant pages: `index` (dashboard cards), `medicines`/`add-medicines`, `categories`, `units`, `batch-management`, `stock-adjustment`, `stock-transfer`, `low-stock`, `expiry-tracking`, `inventory-logs`, `purchases`/`purchase-orders`, `vendors`, `prescriptions`/`add-prescription`/`prescription-verification`, `doctors`, `invoices`, `payments`, report pages, `roles-settings`, `user-settings`, `sign-in`.
Not relevant (skip): `pos*`, racks, manufacturers, sales returns, bank accounts, connected apps, tax report, etc.

### 4.2 Integration approach [PROPOSED]
1. **Use the CSS, not the JS.** Copy `bootstrap.min.css`, compiled `style.css`, `lucide` + `fontawesome` icon fonts and a few images into `resources/` and import them from `main.tsx`. **Do not** load jQuery, `script.js`, DataTables or the plugin bundles; React and jQuery fighting over the DOM is the main integration risk.
2. **Re-theme with CSS variables only:** override `--primary` to a healthcare blue (e.g. `#1E6FD9`), sidebar `--menu-bg` to a dark navy, keep white surfaces. One small `theme.css` file, so the vendor CSS is never edited.
3. **Rebuild the interactive parts as React components** using the template's markup/classes: `Sidebar` (driven by the existing `lib/sidebar.ts` + permissions, collapse state in React), `Header`, `PageHeader`/breadcrumb, `StatCard`, `DataTable` (server-side pagination using the existing `filter/search/sort/per_page` API conventions), `Modal`, `ConfirmDialog`, `FormField`s, `StatusBadge`, `EmptyState`, `Loader`.
4. **No new dependencies at first.** Bootstrap dropdowns/modals are driven by React state. Charts are deferred to Phase 8; if needed, add one chart library at that point, not three.
5. Template HTML is a **reference**, ported page-by-page as each module is built, never bulk-imported.

---

## 5. SQL design file review (`polyclinic_management_mysql.sql`)

### 5.1 Inventory (38 tables, 8 views, 5 stored procedures)

| Group | Tables |
|---|---|
| Org | `organizations`, `branches` |
| Auth/RBAC | `users`, `roles`, `permissions`, `role_permissions`, `user_branch_roles` |
| Patients/staff | `patients`, `doctors`, `doctor_schedules` |
| Visits/clinical | `patient_visits`, `doctor_assignments`, `vital_signs`, `consultations`, `diagnoses`, `consultation_diagnoses` |
| Catalogue/stock | `medicine_categories`, `medicine_units`, `medicines`, `suppliers`, `purchases`, `purchase_items`, `medicine_batches`, `branch_medicines`, `medicine_stock_movements` |
| Rx/dispensing | `prescriptions`, `prescription_items`, `dispensings`, `dispensing_items` |
| Retail | `pharmacy_sales`, `pharmacy_sale_items` |
| Finance | `invoices`, `invoice_items`, `payments`, `payment_allocations`, `expense_categories`, `expenses` |
| Misc | `system_settings`, `audit_logs` |
| Views | `v_invoice_balances`, `v_doctor_queue`, `v_prescription_queue`, `v_low_stock`, `v_expiring_batches`, `v_patient_visit_history`, `v_pharmacy_sales_summary`, `v_branch_daily_revenue` |
| Procedures | `sp_create_patient_visit`, `sp_record_payment`, `sp_receive_purchase`, `sp_post_pharmacy_sale`, `sp_dispense_prescription` |

The clinical/pharmacy core is **well designed**: correct BIGINT UNSIGNED keys, DECIMAL money, batch/expiry-aware stock, stock movement ledger, consultation→prescription→dispensing chain, payment allocations, sensible composite indexes and CHECK constraints. It is a good foundation.

### 5.2 Blocking problems — the file must NOT be imported as-is

| # | Problem |
|---|---|
| S1 | **Destructive vs. Laravel:** it `DROP`s and recreates `users`, `roles`, `permissions`, `organizations`, which would wipe and replace the Laravel/Spatie tables with incompatible structures (`full_name`, `password_hash`, `role_key`…). |
| S2 | **Duplicate systems:** `roles/permissions/role_permissions/user_branch_roles` duplicate Spatie; `audit_logs` duplicates `activity_log`; `system_settings` duplicates `settings`. |
| S3 | **Wrong DB name:** creates/uses `polyclinic_db`; `.env` uses `polyclinic`. |
| S4 | **Syntax error** line 79: `full_name VARCHAR(150) NOT NULL,SS` — the script fails. |
| S5 | Demo users have placeholder password hashes; sample data includes fixed dates. |

**Conclusion:** use the SQL file as the **design reference** and implement it as **Laravel migrations** (ordered, reversible, integrated with existing tables). No raw import.

### 5.3 Design gaps and defects

| # | Finding | Recommendation |
|---|---|---|
| D1 | **No appointments table.** `visit_type='appointment'` cannot represent a future booking (date/time, doctor, no-show, cancellation). | Add `appointments`; an appointment is *converted* into a visit on arrival. |
| D2 | **No allergies or medical history.** Doctors must review both. | Add `patient_allergies`, `patient_medical_histories`. |
| D3 | `doctor_assignments.visit_id UNIQUE` → no reassignment/transfer history. | Remove unique; add `is_current` + status `transferred`; partial uniqueness enforced in the service (MariaDB has no partial indexes). |
| D4 | `branch_medicines.quantity_on_hand` duplicates `SUM(medicine_batches.quantity_on_hand)` → two sources of truth that will drift. | Keep `branch_medicines` only for per-branch `reorder_level`/active flag; **drop its quantity column**; compute stock from batches. |
| D5 | `sp_dispense_prescription` dispenses the **full prescribed qty again** on a partially-dispensed prescription, can't split across batches, always marks `dispensed`, creates no invoice. | Move all business procedures to Laravel services (transaction + `lockForUpdate`, FEFO across multiple batches, partial quantities). **Drop all 5 stored procedures.** |
| D6 | `sp_receive_purchase` overwrites batch `unit_cost` on duplicate batch number. | Handled in `InventoryService`. |
| D7 | No soft deletes on any table; many tables lack `created_at/updated_at` (roles, suppliers, prescriptions, prescription_items, dispensings, payments, invoices, categories, units…). | Add `timestamps()` everywhere; `softDeletes()` on master data (patients, medicines, suppliers, categories, units, doctors). **Clinical/financial records are never deleted**; they are cancelled/voided with a reason. |
| D8 | Prescription statuses lack **Processing**; no cancel reason/cancelled_by; no prescriber audit (`created_by`). | Statuses: `draft, pending, processing, partially_dispensed, dispensed, cancelled` + `cancelled_at/by/reason`. |
| D9 | No **substitution/authorisation** path when a medicine is unavailable. | Add `prescription_item_substitutions` (requested by pharmacist → approved/rejected by doctor). |
| D10 | Patients: no age-only registration, no national ID, no branch of registration, no duplicate-detection index, no soft delete. | Add `dob_is_estimated`, `national_id` (nullable unique), `registered_branch_id`, `created_by`, index `(phone)`, `(date_of_birth, last_name)`. |
| D11 | Medicines: no purchase/cost price (only per batch), no manufacturing date on batches. | Add `default_purchase_price` to medicines; `manufacture_date` to batches and purchase items. |
| D12 | `payment_method` ENUM repeated in payments and expenses. | Small `payment_methods` table (configurable). |
| D13 | No in-app notifications (doctor → pharmacy). | Laravel `notifications` table (standard). |
| D14 | Visit statuses don't match the required workflow. | `scheduled*, waiting, assigned, in_consultation, awaiting_pharmacy, completed, cancelled` (*via appointments). |
| D15 | No document-number sequencing (PAT/VIS/RX/INV/DSP numbers) safe under concurrency. | Add `document_sequences (branch_id, type, year, last_number)` incremented under row lock. |
| D16 | Several ENUMs will need ALTERs as workflows evolve. | Workflow statuses as `VARCHAR(30)` + PHP backed enums + validation; truly fixed sets (sex) may stay ENUM. |
| D17 | Consultation amendments: status `amended` exists, but the previous text is lost. | Signed consultations become immutable; amendments go to `consultation_amendments` (old/new + reason), plus the activity log. |
| D18 | Expenses, retail POS sales | In SQL but not in the brief. Keep `pharmacy_sales` (brief requires "pharmacy sales"); **defer `expenses`** to a later phase unless you want it now. |

MariaDB notes: CHECK constraints work (10.2+); `JSON` is an alias of `LONGTEXT` (fine for Laravel); no partial/functional unique indexes, so "one current assignment per visit" is enforced in code under lock.

---

## 6. Proposed final database architecture

### 6.1 Reused as-is or extended [EXISTING]

| Table | Change |
|---|---|
| `users` | **Add** `username` (nullable unique), `last_login_at`, `default_branch_id` (FK branches). Keep `name/password/status`. Drop unused `role_id` from model. |
| Spatie `roles/permissions/...` | No schema change; seed new roles & permissions. |
| `activity_log` | No change. Branch/IP stored in `properties`. All clinical models use `LogsActivity` (old→new values). |
| `organizations` | **Add** `legal_name`, `default_currency CHAR(3)`. |
| `settings` | Reuse for clinic settings (`setting_type='general'`, slug=`timezone`, `currency`, `inventory_method`, `allow_partial_dispensing`, …). Fix A6. |

### 6.2 New tables [PROPOSED] (31)

**Organisation / staff**
- `branches` (organization_id, code, name, contact, is_active, timestamps, soft deletes)
- `branch_user` (branch_id, user_id, is_default): which branches a user works in. **Roles stay global in Spatie**; this replaces `user_branch_roles`.
- `doctors` (user_id unique, license_number, specialization, consultation_fee DECIMAL(12,2), is_available, timestamps, soft deletes)
- `doctor_schedules` (as SQL + timestamps)
- `document_sequences` (branch_id, type, year, last_number, unique(branch_id,type,year))
- `payment_methods` (name, code, is_active)

**Patients**
- `patients` (SQL columns + `registered_branch_id`, `national_id`, `dob_is_estimated`, `created_by`, soft deletes)
- `patient_allergies` (patient_id, allergen, reaction, severity, noted_by, timestamps)
- `patient_medical_histories` (patient_id, condition_type[chronic/surgical/family/other], description, onset_date, recorded_by, timestamps)

**Reception / visits**
- `appointments` (branch_id, patient_id, doctor_id, scheduled_at, reason, status[scheduled/arrived/cancelled/no_show], visit_id nullable, created_by, cancelled_reason, timestamps)
- `patient_visits` (SQL + `appointment_id`, `queue_number`, `cancelled_reason`; status VARCHAR)
- `doctor_assignments` (visit_id **not unique**, doctor_id, assigned_by, status, is_current, assigned_at, started_at, completed_at, timestamps)
- `vital_signs` (SQL + timestamps)

**Clinical**
- `consultations` (SQL; unique visit_id; status draft/signed; signed_at)
- `consultation_amendments` (consultation_id, field, old_value, new_value, reason, amended_by, timestamps)
- `diagnoses` (catalogue, ICD-style code nullable) and `consultation_diagnoses` (+ id, free-text `custom_diagnosis`, timestamps)
- `prescriptions` (consultation_id, **patient_id**, **doctor_id**, branch_id, prescription_number unique, status, notes, submitted_at, cancelled_*; timestamps). `patient_id/doctor_id` are deliberate *read-optimisation FKs* validated against the consultation on write; the pharmacy queue/search is the hottest query.
- `prescription_items` (SQL + `quantity_dispensed` running total, `status`, timestamps)
- `prescription_item_substitutions` (prescription_item_id, proposed_medicine_id, reason, requested_by, status, decided_by, decided_at)

**Pharmacy / inventory**
- `medicine_categories`, `medicine_units` (+ timestamps, soft deletes)
- `medicines` (SQL + `default_purchase_price`, soft deletes)
- `suppliers` (SQL + timestamps, soft deletes)
- `purchases`, `purchase_items` (SQL + `manufacture_date`, `received_at`, `received_by`, timestamps)
- `medicine_batches` (SQL + `manufacture_date`, `sale_price` nullable override, timestamps)
- `branch_medicines` (branch_id, medicine_id, reorder_level, is_active): **no quantity column**
- `stock_movements` (SQL `medicine_stock_movements`, + `balance_after`, `reference` as morph `reference_type/reference_id`)
- `stock_adjustments` (branch, reason, status, approved_by) + `stock_adjustment_items`
- `stock_transfers` + `stock_transfer_items`: only if multi-branch is enabled (see decision Q1)
- `dispensings`, `dispensing_items` (SQL + timestamps; one row per batch used)
- `pharmacy_sales`, `pharmacy_sale_items` (SQL + timestamps)

**Finance**
- `invoices`, `invoice_items` (SQL + timestamps, `voided_at/by/reason`; `invoice_items.source_type/source_id` morph to dispensing_item / consultation)
- `payments` (SQL + `patient_id`, `payment_method_id`, timestamps, reversal fields), `payment_allocations`

**Framework**
- `notifications` (Laravel standard)

**Not created:** `audit_logs`, `system_settings`, `roles/permissions/role_permissions/user_branch_roles` (existing equivalents); `expenses/expense_categories` (deferred); views and stored procedures (replaced by Eloquent scopes/report queries and services).

### 6.3 Key integrity rules
- All FKs `ON DELETE RESTRICT` (default) for clinical and financial data; cascade only for pure child rows (e.g. `invoice_items` → `invoices`) where the parent can't be hard-deleted anyway.
- Money `DECIMAL(12,2)`/`DECIMAL(14,2)`; quantities `DECIMAL(12,3)`.
- CHECKs kept: quantities > 0, `quantity_on_hand >= 0`, `quantity_dispensed <= quantity_prescribed` (enforced in service, since a CHECK can't see the sibling table).
- Unique numbers per branch (`branch_id, *_number`).
- Indexes: queue `(branch_id, status, visit_at)`; doctor worklist `(doctor_id, is_current, status)`; Rx queue `(branch_id, status, created_at)`; FEFO `(branch_id, medicine_id, expiry_date)`; patient search `(phone)`, `(last_name, first_name)`, `(patient_number)`, `(national_id)`.

---

## 7. ERD

```mermaid
erDiagram
    organizations ||--o{ branches : has
    branches ||--o{ branch_user : ""
    users ||--o{ branch_user : ""
    users ||--o| doctors : "is"
    doctors ||--o{ doctor_schedules : has
    branches ||--o{ doctor_schedules : at

    organizations ||--o{ patients : registers
    patients ||--o{ patient_allergies : has
    patients ||--o{ patient_medical_histories : has
    patients ||--o{ appointments : books
    doctors ||--o{ appointments : with
    appointments |o--o| patient_visits : "becomes"
    patients ||--o{ patient_visits : makes
    branches ||--o{ patient_visits : at
    patient_visits ||--o{ doctor_assignments : "assigned (history)"
    doctors ||--o{ doctor_assignments : receives
    patient_visits ||--o{ vital_signs : records
    patient_visits ||--o| consultations : has
    doctors ||--o{ consultations : conducts
    consultations ||--o{ consultation_amendments : audited
    consultations ||--o{ consultation_diagnoses : has
    diagnoses ||--o{ consultation_diagnoses : used_in

    consultations ||--o{ prescriptions : produces
    prescriptions ||--|{ prescription_items : contains
    medicines ||--o{ prescription_items : prescribed
    prescription_items ||--o{ prescription_item_substitutions : may_have
    prescriptions ||--o{ dispensings : fulfilled_by
    dispensings ||--|{ dispensing_items : contains
    prescription_items ||--o{ dispensing_items : fulfils
    medicine_batches ||--o{ dispensing_items : from

    medicine_categories ||--o{ medicines : groups
    medicine_units ||--o{ medicines : measures
    suppliers ||--o{ purchases : supplies
    branches ||--o{ purchases : receives
    purchases ||--|{ purchase_items : contains
    medicines ||--o{ purchase_items : bought
    purchase_items ||--o| medicine_batches : creates
    medicines ||--o{ medicine_batches : stocked_as
    branches ||--o{ medicine_batches : holds
    branches ||--o{ branch_medicines : configures
    medicines ||--o{ branch_medicines : ""
    medicine_batches ||--o{ stock_movements : ledger
    stock_adjustments ||--|{ stock_adjustment_items : contains

    branches ||--o{ pharmacy_sales : at
    pharmacy_sales ||--|{ pharmacy_sale_items : contains
    medicine_batches ||--o{ pharmacy_sale_items : from

    patients ||--o{ invoices : billed
    patient_visits ||--o{ invoices : for
    invoices ||--|{ invoice_items : contains
    dispensings |o--o| invoices : billed_as
    pharmacy_sales |o--o| invoices : billed_as
    payments ||--|{ payment_allocations : allocates
    invoices ||--o{ payment_allocations : settled_by
    payment_methods ||--o{ payments : via
```

---

## 8. Department workflows

### 8.1 Reception
1. Search patient (number / name / phone / national ID) → duplicate warning if phone or name+DOB match → register (number from `document_sequences`, e.g. `PAT-000123`).
2. Either book an **appointment** (future date, doctor) or create a **walk-in visit**.
3. On arrival: appointment → visit (`waiting`, queue number).
4. Assign doctor → `doctor_assignments` row (`is_current=1`), visit `assigned`. Reassignment closes the old row (`transferred`) and opens a new one.
5. Optional: record vitals (reception/nurse permission).
6. Reception dashboard queries: totals, today's registrations, today's appointments, waiting, assigned, completed.

### 8.2 Doctor
1. Worklist = current assignments for the logged-in doctor (status `assigned`/`in_consultation`).
2. "Start" → assignment `in_progress`, visit `in_consultation`, consultation `draft` created.
3. Review profile: allergies, history, previous consultations/prescriptions, vitals.
4. Record notes, diagnoses (catalogue or free text), vitals.
5. Create prescription (1..n items; allergy warning if a medicine matches a recorded allergen). Submit → status `pending`, `PrescriptionSubmitted` event → in-app notification to users with `dispense prescriptions` in that branch.
6. Sign/complete consultation → immutable; later changes are amendments only. Visit → `awaiting_pharmacy` (if Rx) or `completed`.
7. Doctors have **no** inventory permissions; they see stock availability read-only while prescribing.

### 8.3 Pharmacy
1. Queue: `pending / processing / partially_dispensed` prescriptions for the branch; search by Rx number, patient name/number.
2. Open → status `processing` (locked to that pharmacist) → per item shows prescribed qty, already dispensed, available (non-expired) stock.
3. Enter quantity to dispense per item (≤ remaining, ≤ available). `DispensationService` in one DB transaction:
   - lock prescription + candidate batches (`SELECT … FOR UPDATE`), FEFO order, skip expired;
   - split across batches as needed → `dispensing_items` per batch;
   - decrement `medicine_batches.quantity_on_hand`; write `stock_movements` (`dispense_out`);
   - update `prescription_items.quantity_dispensed`; set Rx `partially_dispensed` or `dispensed`;
   - create invoice + items for dispensed lines; activity log.
4. Unavailable medicine → pharmacist requests substitution → doctor approves/rejects. The pharmacist never edits the prescribed medicine or dose.
5. Payment recorded (`BillingService`) → invoice `partially_paid`/`paid`. When all Rx are closed, visit → `completed`.
6. Also: purchases (draft → receive creates batches + `purchase_in` movements), adjustments (with reason/approval), low-stock / expiry lists, retail sales.

---

## 9. Potential technical problems

| Risk | Mitigation |
|---|---|
| Stock race conditions (two pharmacists, same batch) | Transactions + `lockForUpdate()` on batches and prescription; DB CHECK `quantity_on_hand >= 0` as last line of defence. |
| Number collisions (RX/INV) under concurrency | `document_sequences` row lock, not `MAX(id)+1`. |
| Unauthorised patient-record access | Route permission middleware **plus** Policies (e.g. doctor sees clinical detail of patients assigned to them, or with `view all clinical records`); fix filter whitelist (A2). |
| jQuery template vs React | CSS-only adoption; React re-implementation of behaviour. |
| Drift between denormalised stock totals | Single source of truth (batches) (D4). |
| MariaDB vs MySQL differences | No partial indexes/generated-column tricks; test migrations on the actual MariaDB 10.11. |
| ENUM changes later | VARCHAR + PHP enums for workflow statuses. |
| Activity log growth | Index `subject_type/subject_id` (exists via morphs), log only meaningful changes (`logOnlyDirty`). Pruning policy later. |
| Login split (A1) | Unified staff login before any role testing. |
| Dependencies not installed | `composer install`, `pnpm install` before Phase 2. |

---

## 10. Recommended implementation sequence

| Phase | Content |
|---|---|
| **2a** Foundation fixes | Install deps; fix A1–A6; FormRequest + API Resource pattern; base layout shell (DreamPOS CSS, Sidebar, Header, DataTable, Modal, StatCard). |
| **2b** Schema | Migrations in dependency order: branches → doctors → patients(+allergies/history) → appointments/visits/assignments/vitals → catalogue (categories/units/medicines/suppliers) → purchases/batches/movements → consultations/diagnoses → prescriptions/substitutions → dispensings → sales → invoices/payments → sequences/notifications. Models + relationships + factories. Permission & role seeder (Administrator, Receptionist, Doctor, Pharmacist; optionally Cashier). |
| **3** Reception | Patients (search, duplicate check, CRUD, history), appointments, visits, assignment, queue, dashboard. |
| **4** Doctor | Worklist, patient chart, consultation, diagnoses, vitals, prescriptions, notifications, dashboard. |
| **5** Pharmacy | Catalogue, suppliers, purchases/receiving, inventory/batches, adjustments, Rx queue, dispensing (FEFO, partial), substitutions, retail sales, dashboard. |
| **6** Finance | Invoices, payments, allocations, reports. |
| **7** Tests | Feature tests per workflow: reception→doctor, doctor→pharmacy, FEFO deduction, partial dispensing, expired-batch rejection, permission denial per role. |
| **8** UI polish & reports | Exports, filters, performance. |

---

## 11. Decisions needed before Phase 2

1. **Branches:** the SQL is multi-branch, while the brief says "small polyclinic". Recommended: keep `branch_id` on operational tables, seed one default branch, and hide branch UI while only one exists. Stock transfers are built only if you want multiple branches now.
2. **Login model:** one staff login, with access decided by Spatie roles (recommended), or keep the admin/user split.
3. **Cashier role:** separate cashier, or reception/pharmacy take payments?
4. **Retail pharmacy sales** (no prescription), now in Phase 5 or later?
5. **Expenses module:** defer (recommended) or include in Phase 6?
6. **Vitals:** who records them, reception/nurse or doctor only?

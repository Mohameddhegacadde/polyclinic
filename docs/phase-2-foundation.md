# Phase 2: Foundation (database, authentication, layout, dashboard, logs)

## Decisions taken (approved 2026-12-20)

1. **No branches.** Single clinic: no `branches` table and no `branch_id` columns. The clinic profile is the existing `organizations` row.
2. **No duplicate tables or columns.**
   - Users, roles, permissions → existing Laravel `users` + Spatie tables (SQL `users/roles/permissions/role_permissions/user_branch_roles` dropped).
   - Audit → Spatie `activity_log` (SQL `audit_logs` dropped).
   - Settings → existing `settings` (SQL `system_settings` dropped).
   - `branch_medicines` dropped: stock = `SUM(medicine_batches.quantity_on_hand)` (non-expired), reorder level is on `medicines`.
   - Prescriptions reach patient and doctor through `consultation → visit`; no copies of `patient_id`/`doctor_id`.
   - SQL views and stored procedures dropped; that logic will live in Laravel services (transactions + row locks).
3. **SPA in `resources/js`** (React + TypeScript, existing auth/services kept).
4. **DreamPOS converted to React.** Only its CSS is used (`resources/js/src/assets/theme`); jQuery/Bootstrap JS are not loaded.

## Database

Migrations `database/migrations/2026_12_20_*`:

| Migration | Tables |
|---|---|
| `add_clinic_fields_to_organizations` | + `legal_name`, `default_currency` |
| `create_doctors_tables` | `doctors`, `doctor_schedules` |
| `create_patients_table` | `patients` |
| `create_visit_tables` | `patient_visits`, `doctor_assignments` (history kept, not unique per visit), `vital_signs` |
| `create_clinical_tables` | `consultations`, `diagnoses`, `consultation_diagnoses` |
| `create_medicine_catalog_tables` | `medicine_categories`, `medicine_units`, `medicines`, `suppliers` |
| `create_purchase_and_stock_tables` | `purchases`, `purchase_items`, `medicine_batches`, `stock_movements` |
| `create_prescription_tables` | `prescriptions`, `prescription_items`, `dispensings`, `dispensing_items` |
| `create_pharmacy_sales_tables` | `pharmacy_sales`, `pharmacy_sale_items` |
| `create_billing_tables` | `invoices`, `invoice_items`, `payments`, `payment_allocations` |
| `create_expense_tables` | `expense_categories`, `expenses` |
| `create_notifications_table` | Laravel `notifications` |

Rules: BIGINT UNSIGNED keys, `DECIMAL` money/quantities, FKs restrict deletes, CHECK constraints for quantities/amounts (MariaDB 10.11), timestamps on every table, soft deletes on master data. Workflow statuses are `VARCHAR` + PHP enums (`app/Enums`).

Not created yet (to discuss): appointments, patient allergies / medical history, prescription substitutions, document number sequences, stock adjustments.

## Roles and permissions

`database/seeders/RolePermissionSeeder.php` (safe to re-run): 40 permissions in 5 groups; roles `admin` (all), `receptionist`, `doctor`, `pharmacist`.
Local demo accounts (password `password`, only seeded when `APP_ENV=local`):
`admin@example.com`, `reception@example.com`, `doctor@example.com`, `pharmacy@example.com`.

## Authentication changes

- `POST /api/v1/auth/login` is the single staff login; any **active** account may sign in, and access comes from roles. Response now includes roles + permissions.
- Inactive **and suspended** accounts are refused (suspended were let in before).
- Public `POST /auth/register` disabled; broken `/auth/google/login` route removed (method never existed).
- Login routes rate-limited (10/min).

## Security fixes

- `filter[...]` query parameters only accept whitelisted columns (`ApiFilterTrait`).
- `/logs/*` now require `view logs` (was commented out).
- `trashed()` sort field/direction whitelisted.
- `GET /organizations/profile` no longer swallowed by `/{id}`.
- `Settings` model fillable `credential` → `details` (actual column).
- Removed dead `User::role()` / `role_id`.

## API added

`GET /api/v1/dashboard` (`view dashboard`) → `DashboardService` returns only the sections the user's permissions allow: `reception`, `doctor` (if the user has a doctor profile), `pharmacy`, `finance`, `recent_activity`.

## Frontend

- `components/AppShell.tsx`, `layout/Header.tsx`, `layout/Sidebar.tsx`, `layout/AuthLayout.tsx`: DreamPOS layout in React.
- `components/ui/`: `DataTable`, `Pagination`, `Modal`, `Dropdown`, `StatCard`, `PageHeader`, `EmptyState`, `PageLoader`, `Logo`.
- Pages: `Login`, `LockScreen`, `Dashboard`, `logs/ActivityLogs`, `NotFound`, `Unauthorized`.
- `lib/sidebar.ts`: full navigation, permission-filtered; unbuilt modules are shown disabled with a "Soon" badge.

## Environment notes

- XAMPP ships PHP 8.6. Laravel was updated 12.19 → 12.77 (within `^12.0`) and `nette/schema`, `nette/utils` updated, because the old lock did not support PHP 8.6.
- Composer is not installed globally; PHP's `zip` extension is off in `php.ini`, so run Composer with `php -d extension=zip composer.phar ...`.
- `npx` fails because of the space in the Windows user path; use `node node_modules/vite/bin/vite.js` / `node node_modules/typescript/bin/tsc`.

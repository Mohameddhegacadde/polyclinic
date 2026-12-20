# Phase 3 — Patients, Reception and Appointments

## Database (migration `2026_12_20_101100_create_appointments_tables`)

| Table / change | Purpose |
|---|---|
| `number_sequences` | One row per numbering series. The row is locked while a number is taken, so numbers never clash. Formats: `PT-000001`, `VS-YYYYMMDD-0001`, `AP-YYYYMMDD-0001`. |
| `appointments` | Patient, doctor, `scheduled_at`, `duration_minutes`, stored `ends_at` (for indexed overlap checks), status, reason, notes, booked/confirmed/cancelled audit fields. CHECKs: duration 5–480, `ends_at > scheduled_at`. |
| `patient_visits` + `appointment_id` (unique), `cancelled_at`, `cancelled_by`, `cancellation_reason` | Links a visit to the appointment it came from; records visit cancellation. |

## Permissions added

`delete patients` (admin only), `view appointments` (receptionist, doctor), `manage appointments` (receptionist).
Re-run `php artisan db:seed --class=RolePermissionSeeder` after pulling.

## Rules enforced by the API

**Patients**
- First name, last name and sex are required. Date of birth cannot be in the future. Phone and blood group are validated.
- Duplicate check: if the phone number matches another patient, or the first name, last name and date of birth all match, the API returns **409** with the matching records. The user has to confirm (`confirm_duplicate`) before the patient is created.
- A patient cannot be deleted while they are in the queue or have upcoming appointments. Deletion is a soft delete.

**Visits (check-in)**
- The patient must be active, and can only be in the queue once (waiting, assigned or in consultation).
- Manual check-in types are walk-in, follow-up and emergency. Visits of type "appointment" are only created by checking in an appointment.
- A doctor can be assigned at check-in or later. Changing the doctor keeps the old assignment, marked `transferred`. Reception can only change the doctor or cancel while the visit is waiting or assigned.
- Vital signs: at least one measurement is required, each value is range-checked, and diastolic must be lower than systolic. They cannot be recorded on closed visits.
- Cancelling a visit requires a reason, and also cancels the open doctor assignment.

**Appointments**
- The time must be in the future, and the doctor must be available with an active account.
- No overlap for the same doctor or the same patient. Booked, confirmed and arrived appointments all hold their slot. The doctor's row is locked during the check, so two receptionists cannot book the same slot at once.
- Doctor schedules: if a doctor has any active `doctor_schedules` rows, appointments must fit inside the working hours for that weekday. A doctor with no schedule can be booked at any time. There is no screen for editing schedules yet.
- Status flow:
  - `booked` → `confirmed`
  - `booked` or `confirmed` → `cancelled` (reason required)
  - `booked` or `confirmed` → `no_show` (only after the start time)
  - `booked` or `confirmed` → `arrived`, by checking in. This only works on the appointment's own day, and it opens a visit already assigned to the appointment's doctor.
- Arrived, cancelled and no-show appointments can no longer be changed.

Every create, update, transition and check-in is written to the activity log under the modules `patients`, `visits` and `appointments`.

## API (`/api/v1`)

| Method | Path | Permission |
|---|---|---|
| GET | `/patients`, `/patients/lookup?q=`, `/patients/{id}` | view patients |
| POST / PATCH / DELETE | `/patients`, `/patients/{id}` | create / edit / delete patients |
| GET | `/visits`, `/visits/queue`, `/visits/{id}` | view visits |
| POST | `/visits` (check-in), `/visits/{id}/vitals`, `/visits/{id}/cancel` | manage visits (+ assign doctors when `doctor_id` is sent) |
| POST | `/visits/{id}/assign` | assign doctors |
| GET | `/appointments`, `/appointments/doctor-day`, `/appointments/{id}` | view appointments |
| POST / PATCH | `/appointments`, `/appointments/{id}`, `…/confirm`, `…/cancel`, `…/no-show` | manage appointments |
| POST | `/appointments/{id}/check-in` | manage appointments **and** manage visits |
| GET | `/doctors/options` | view doctors, assign doctors, view visits or view appointments |

## Frontend

| Route | Page |
|---|---|
| `/patients` | Search and filter patients, register a patient (with the duplicate warning) |
| `/patients/:id` | Profile, upcoming appointments, visit history; Edit, Check In, Book Appointment, Delete |
| `/queue` | Live queue (refreshes every 30 s): counts, time waited, whether vitals were taken, actions |
| `/visits` | Visits by date range, status, type and doctor |
| `/visits/:id` | Visit details, vital signs, assignment history; Assign/Change Doctor, Record Vitals, Cancel |
| `/appointments` | Day view; book, confirm, reschedule, check in, no-show, cancel. The booking form shows the doctor's booked slots for the chosen day |

Buttons only appear when the user's permissions and the record's status allow the action. The API enforces the same rules.

## Time zone

`config/app.php` now reads `APP_TIMEZONE`, which is set to `America/Los_Angeles` in `.env` to match this machine. **Set it to the clinic's own time zone.** Appointment times are local wall-clock times, and "today" is worked out in this zone.

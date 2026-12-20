# Phase 4 — Clinical (Doctors, Consultations, Prescriptions)

This phase also includes two smaller changes:

- **Dashboard:** Recent Activity was removed. The dashboard now shows real charts: visits per day for 14 days, visit types for 30 days, and appointments for the next 7 days.
- **Patients:** a single `full_name` field replaces first, middle and last name. Migration `101200` backfills existing names and can be rolled back.

## Workflow

```
Reception assigns doctor ─► My Queue (doctor) ─► Start consultation
   visit: assigned            visit: in_consultation, assignment: in_progress
        │
        ├─ notes (HPI, examination, assessment, plan, follow-up date)
        ├─ diagnoses (ICD-10 list, first = primary, doctors may add new ones)
        └─ prescription lines (draft RX, allergy check per line)
        │
Complete ─► consultation signed (read-only), assignment completed
            draft RX → pending (sent to pharmacy) → visit awaiting_pharmacy
            no medicines → visit completed
Doctor may cancel a *pending* prescription (with reason) → visit completed
```

## Database

New tables: `patient_allergies` and `patient_conditions`, in migration `2026_12_20_101300`.

Existing tables are used unchanged: `consultations`, `consultation_diagnoses`, `diagnoses`, `prescriptions`, `prescription_items`, `doctors` and `doctor_schedules`.

## Rules enforced on the server

- Only the doctor assigned to the visit can start its consultation. Only the consultation's own doctor can change it, and only while it is a draft.
- A consultation must have at least one diagnosis before it can be completed.
- Allergy check: when a medicine matches an active allergy, by name or by medicine id, the line is rejected with a 422. The doctor can still prescribe it by confirming `acknowledge_allergy`; the override is written to the activity log as `allergy_override`.
  - **Limitation:** drug classes are not matched. An allergy recorded as "Penicillin" does not flag Amoxicillin.
- The same medicine cannot be added twice to one prescription. Quantity must be more than 0.
- Doctor schedules: times on the same day must not overlap, and the end time must be after the start time. Appointments are checked against these hours; with no hours set, the doctor can be booked at any time.
- Prescription, consultation and history changes run in database transactions and are written to the activity log.

## API (prefix `/api/v1`)

| Endpoint | Permission |
|---|---|
| `GET consultations`, `GET consultations/{id}` | view consultations |
| `GET consultations/my-queue`, `POST consultations/start/{visit}`, `PATCH consultations/{id}`, diagnoses endpoints, `POST consultations/{id}/complete` | manage consultations |
| `POST/PATCH/DELETE consultations/{id}/items[/{item}]` | create prescriptions |
| `GET prescriptions`, `GET prescriptions/{id}` | view prescriptions |
| `POST prescriptions/{id}/cancel` | create prescriptions (prescribing doctor only) |
| `GET diagnoses/lookup`, `POST diagnoses` | see `routes/api/v1/clinical.php` |
| `GET medicines/lookup` (includes available stock) | create prescriptions / view medicines / edit patients |
| `GET patients/{id}/history`; POST/PATCH for allergies and conditions | view / edit patients or consultations |
| `GET doctors`; `POST`, `PATCH`, `PUT schedules` and `GET candidates` | view doctors / manage doctors |

## Frontend

| Page | Route | Who |
|---|---|---|
| My Queue | `/my-queue` | Doctors. Shows the doctor's assigned patients with an allergy badge, plus Start and Continue buttons. Refreshes every 30 s. |
| Consultation workspace | `/consultations/:id` | The owning doctor can edit it. Everyone with the view permission sees it read-only. |
| Consultations | `/consultations` | Filters by date, status, doctor and "only mine". |
| Prescriptions | `/prescriptions` | Clicking a prescription opens its detail. The prescribing doctor can cancel it while it is pending. |
| Doctors | `/doctors` | Admin: add or edit doctor profiles and set working hours. |

Other pages changed:

- **Patient profile:** now shows a Medical History card (allergies and conditions) and the latest consultations.
- **Visit detail:** now shows an allergy banner. If the visit is in the doctor's queue, it also shows Start/Continue Consultation.

## Seed data

- `ClinicReferenceSeeder` adds 34 common ICD-10 diagnoses.
- `DemoMedicineSeeder` adds 15 demo medicines, **local environment only**, with no stock. The pharmacy phase will add the stock.

## Verified

- Clinical API test: 62/62 passed.
- Reception API test: 51/51 passed.
- Headless browser test of the full doctor flow passed: queue, notes, diagnosis lookup, allergy override, completion, the prescription list and its detail, the read-only view, and the Doctors page with working hours.

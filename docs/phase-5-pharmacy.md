# Phase 5 — Pharmacy (queue, dispensing, medicines, inventory)

## Workflow

```
Doctor completes consultation ─► prescription: pending ─► Prescription Queue (oldest first)
Pharmacist opens it ─► enters quantity per medicine ─► Dispense
   FEFO: batch with the earliest expiry is used first; expired batches are never used
   all lines complete ─► prescription: dispensed; visit awaiting_pharmacy → completed
   some lines left    ─► prescription: partially_dispensed (stays in the queue)
```

## Rules enforced on the server (`App\Services\PharmacyService`)

- One database transaction per hand-out; prescription row is locked.
- Quantity cannot exceed what is left on the prescription, or the in-date stock available.
- Every change of `medicine_batches.quantity_on_hand` writes a `stock_movements` row (`dispense_out`, `purchase_in`, `adjustment_in/out`, `expired_out`).
- Receive stock: expiry must be in the future; same medicine + batch number tops up that batch (expiry must match).
- Adjustments need a reason and cannot take a batch below zero.
- Hand-outs are numbered `DS-YYYYMMDD-0001`. The price used is the medicine's `default_sale_price` (invoicing comes in the billing phase; `dispensings.invoice_id` stays empty).

## API (prefix `/api/v1`, routes in `routes/api/v1/pharmacy.php`)

| Endpoint | Permission |
|---|---|
| `GET pharmacy/queue`, `GET pharmacy/prescriptions/{id}`, `POST pharmacy/prescriptions/{id}/dispense` | dispense prescriptions |
| `GET medicines`, `GET medicines/{id}` | view medicines |
| `POST medicines`, `PATCH medicines/{id}`, `GET/POST medicines/categories`, `GET/POST medicines/units` | manage medicines |
| `GET inventory/summary`, `inventory/batches`, `inventory/movements` | view inventory |
| `POST inventory/receive` | manage purchases |
| `POST inventory/batches/{id}/adjust` | adjust stock |

## Frontend

| Page | Route |
|---|---|
| Prescription Queue | `/pharmacy/queue` (refreshes every 30 s) |
| Dispense | `/pharmacy/queue/:id` |
| Medicines | `/medicines` |
| Inventory (summary, batches, receive, adjust) | `/inventory` |
| Stock Movements | `/stock-movements` |

## Added after the first pass

| Module | Route | Rules |
|---|---|---|
| Suppliers | `/suppliers` | CRUD; a supplier with purchases can only be made inactive. |
| Categories & Units | `/medicine-setup` | CRUD; cannot delete one still used by a medicine. |
| Purchases | `/purchases` | Draft → **Receive** (creates/tops up batches, writes `purchase_in` movements) or Cancel. Only drafts can be edited. Expiry must be in the future. Numbered `PO-YYYYMMDD-0001`. |
| Pharmacy Sales | `/pharmacy-sales` | Walk-in sales, FEFO deduction, `SL-YYYYMMDD-0001`. Medicines that need a prescription are refused. Cancelling a sale returns the stock (`return_in`). |

Medicines can now be deleted (blocked while they have stock or were ever prescribed).

## Not in this phase

Substitution requests (pharmacist → doctor) and invoicing/payment for dispensed items and sales (billing phase). Finance (invoices, payments, expenses, reports) and Administration (users, roles, settings, trash) pages are still marked "Soon".

## Verified

API walk-through: receive stock into two batches → doctor prescribes → queue → over-dispense rejected (422) → FEFO took the earlier-expiry batch first → partial then completed dispensing → insufficient stock rejected → doctor gets 403 on the queue.

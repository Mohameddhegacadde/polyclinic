# Phase 7 — Finance

Pages (sidebar → Finance): **Invoices** `/invoices`, **Payments** `/payments`, **Expenses** `/expenses`, **Reports** `/reports`.

## How billing works
- **Invoices**: "Bill a visit" pre-fills the doctor's consultation fee plus medicines dispensed for that visit that are not billed yet (tracked per line in `invoice_items.dispensing_id`, so a dispensed medicine is never billed twice unless the invoice is voided). "Custom invoice" is free-form (optional patient).
- **Pharmacy walk-in sales** automatically create an invoice that is paid in full at the counter (method chosen on the sale form). Cancelling the sale reverses the payment and voids the invoice.
- **Payments** are allocated to an invoice (no overpayment). Paid amount / balance are always derived from *completed* payments, so reversing a payment puts the money back on the invoice. Statuses: Unpaid → Partly paid → Paid; Void.
- An invoice with payments cannot be voided until they are reversed. Nothing financial is ever deleted.
- **Expenses**: categories + expenses (edit, void with reason). Voided expenses are excluded from reports.
- **Reports**: invoiced, collected, expenses, net, outstanding; daily collected/spent charts; collected by method; invoiced by type; expenses by category; oldest unpaid invoices; CSV export and print.
- Print: invoice, payment receipt and the pharmacy-sale receipt open a print-ready window.

## Permissions
`view invoices`, `manage invoices` (create/void/reverse payment — receptionist now has it), `record payments`, `view expenses`, `manage expenses`, `view reports`.

## API
`/invoices` (list/show/store, `billable-visits`, `visit-draft/{visit}`, `{id}/payments`, `{id}/void`), `/payments` (list, `{id}/reverse`), `/expenses` (+ `/categories`, `{id}/void`), `GET /finance/summary?date_from&date_to`.

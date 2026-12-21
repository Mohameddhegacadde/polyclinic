<?php

namespace App\Services;

use App\Models\Dispensing;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\PatientVisit;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\PharmacySale;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Invoices and payments. Paid amount and balance are always derived from the
 * allocations of *completed* payments, so reversing a payment just works.
 */
class BillingService
{
    public const METHODS = ['cash', 'card', 'mobile_money', 'bank_transfer', 'insurance', 'other'];

    /** Suggested lines for billing a visit: consultation fee + dispensed, not-yet-billed medicines. */
    public function visitDraft(PatientVisit $visit): array
    {
        $lines = [];
        $assignment = $visit->assignments()->with('doctor.user:id,name')->latest('id')->first();
        $fee = $assignment?->doctor?->consultation_fee;
        if ($fee !== null && (float) $fee > 0) {
            $lines[] = [
                'item_type' => 'consultation', 'description' => 'Consultation — ' . ($assignment->doctor->user->name ?? 'Doctor'),
                'quantity' => 1, 'unit_price' => (float) $fee,
            ];
        }

        $dispensings = Dispensing::query()
            ->where('status', '!=', 'cancelled')
            ->whereNotExists(fn ($n) => $n->select(DB::raw(1))->from('invoice_items')->join('invoices', 'invoices.id', '=', 'invoice_items.invoice_id')
                ->whereColumn('invoice_items.dispensing_id', 'dispensings.id')->where('invoices.status', '!=', 'void'))
            ->whereHas('prescription.consultation', fn ($c) => $c->where('visit_id', $visit->id))
            ->with('items.prescriptionItem.medicine:id,generic_name,brand_name,strength')->get();

        foreach ($dispensings as $d) {
            foreach ($d->items as $i) {
                $m = $i->prescriptionItem?->medicine;
                $lines[] = [
                    'item_type' => 'medicine', 'description' => trim(($m->generic_name ?? 'Medicine') . ' ' . ($m->strength ?? '')),
                    'medicine_id' => $m?->id, 'dispensing_id' => $d->id, 'quantity' => (float) $i->quantity_dispensed, 'unit_price' => (float) $i->unit_price,
                ];
            }
        }

        return ['lines' => $lines, 'dispensing_ids' => $dispensings->pluck('id')->all()];
    }

    public function create(array $data, User $by): Invoice
    {
        return DB::transaction(function () use ($data, $by) {
            $subtotal = 0.0;
            $rows = [];
            foreach ($data['items'] as $i) {
                $line = round((float) $i['quantity'] * (float) $i['unit_price'], 2);
                $subtotal += $line;
                $rows[] = [
                    'item_type' => $i['item_type'] ?? 'other', 'description' => $i['description'], 'medicine_id' => $i['medicine_id'] ?? null, 'dispensing_id' => $i['dispensing_id'] ?? null,
                    'quantity' => $i['quantity'], 'unit_price' => $i['unit_price'], 'line_total' => $line,
                ];
            }
            $discount = min((float) ($data['discount_amount'] ?? 0), $subtotal);
            $tax = (float) ($data['tax_amount'] ?? 0);

            $invoice = Invoice::create([
                'patient_id' => $data['patient_id'] ?? null,
                'visit_id' => $data['visit_id'] ?? null,
                'invoice_number' => NumberSequence::next('INV', now()->format('Ymd')),
                'invoice_type' => $data['invoice_type'] ?? 'other',
                'issued_at' => now(),
                'due_date' => $data['due_date'] ?? null,
                'status' => 'issued',
                'subtotal' => $subtotal,
                'discount_amount' => $discount,
                'tax_amount' => $tax,
                'total_amount' => round($subtotal - $discount + $tax, 2),
                'notes' => $data['notes'] ?? null,
                'created_by' => $by->id,
            ]);
            foreach ($rows as $r) {
                InvoiceItem::create($r + ['invoice_id' => $invoice->id]);
            }

            return $invoice;
        });
    }

    public function refreshStatus(Invoice $invoice): Invoice
    {
        if ($invoice->status === 'void') {
            return $invoice;
        }
        $paid = $invoice->paidAmount();
        $status = $paid <= 0 ? 'issued' : ($paid + 0.004 >= (float) $invoice->total_amount ? 'paid' : 'partially_paid');
        $invoice->update(['status' => $status]);

        return $invoice;
    }

    public function pay(Invoice $invoice, float $amount, string $method, ?string $reference, ?string $notes, User $by): Payment
    {
        return DB::transaction(function () use ($invoice, $amount, $method, $reference, $notes, $by) {
            $invoice = Invoice::whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            if ($invoice->status === 'void') {
                throw ValidationException::withMessages(['amount' => 'This invoice is void.']);
            }
            $balance = round((float) $invoice->total_amount - $invoice->paidAmount(), 2);
            if ($balance <= 0) {
                throw ValidationException::withMessages(['amount' => 'This invoice is already fully paid.']);
            }
            if ($amount - $balance > 0.004) {
                throw ValidationException::withMessages(['amount' => 'The amount is more than the balance due (' . number_format($balance, 2) . ').']);
            }

            $payment = Payment::create([
                'receipt_number' => NumberSequence::next('RC', now()->format('Ymd')),
                'payment_date' => now(), 'amount' => $amount, 'payment_method' => $method,
                'transaction_reference' => $reference, 'received_by' => $by->id, 'status' => 'completed', 'notes' => $notes,
            ]);
            PaymentAllocation::create(['payment_id' => $payment->id, 'invoice_id' => $invoice->id, 'allocated_amount' => $amount]);
            $this->refreshStatus($invoice);

            return $payment;
        });
    }

    public function reversePayment(Payment $payment, string $reason, User $by): Payment
    {
        return DB::transaction(function () use ($payment, $reason, $by) {
            $payment = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($payment->status !== 'completed') {
                throw ValidationException::withMessages(['reason' => 'This payment was already reversed.']);
            }
            $payment->update(['status' => 'reversed', 'notes' => trim(($payment->notes ? $payment->notes . ' | ' : '') . "Reversed: $reason")]);
            foreach ($payment->allocations()->with('invoice')->get() as $a) {
                $this->refreshStatus($a->invoice);
            }

            return $payment;
        });
    }

    public function void(Invoice $invoice, string $reason, User $by): Invoice
    {
        return DB::transaction(function () use ($invoice, $reason, $by) {
            $invoice = Invoice::whereKey($invoice->id)->lockForUpdate()->firstOrFail();
            if ($invoice->status === 'void') {
                throw ValidationException::withMessages(['reason' => 'This invoice is already void.']);
            }
            if ($invoice->paidAmount() > 0) {
                throw ValidationException::withMessages(['reason' => 'Reverse the payments on this invoice first.']);
            }
            $invoice->update(['status' => 'void', 'voided_at' => now(), 'voided_by' => $by->id, 'void_reason' => $reason]);

            return $invoice;
        });
    }

    /** Walk-in sale: invoice issued and paid in full at the counter. */
    public function invoiceSale(PharmacySale $sale, string $method, User $by): Invoice
    {
        $sale->loadMissing('items.medicine:id,generic_name,brand_name,strength');
        $invoice = $this->create([
            'patient_id' => $sale->patient_id, 'invoice_type' => 'pharmacy_sale', 'discount_amount' => $sale->discount_amount,
            'notes' => "Pharmacy sale {$sale->sale_number}",
            'items' => $sale->items->map(fn ($i) => [
                'item_type' => 'medicine', 'description' => trim($i->medicine->generic_name . ' ' . ($i->medicine->strength ?? '')),
                'medicine_id' => $i->medicine_id, 'quantity' => $i->quantity, 'unit_price' => $i->unit_price,
            ])->all(),
        ], $by);
        $sale->update(['invoice_id' => $invoice->id]);
        if ((float) $invoice->total_amount > 0) {
            $this->pay($invoice, (float) $invoice->total_amount, $method, null, "Sale {$sale->sale_number}", $by);
        }

        return $invoice;
    }

    /** Cancelled sale: refund (reverse) its payments and void the invoice. */
    public function cancelSaleInvoice(PharmacySale $sale, string $reason, User $by): void
    {
        if (! $sale->invoice_id) {
            return;
        }
        $invoice = Invoice::find($sale->invoice_id);
        if (! $invoice || $invoice->status === 'void') {
            return;
        }
        foreach ($invoice->allocations()->with('payment')->get() as $a) {
            if ($a->payment->status === 'completed') {
                $this->reversePayment($a->payment, "Sale cancelled: $reason", $by);
            }
        }
        $this->void($invoice->refresh(), "Sale cancelled: $reason", $by);
    }
}

<?php

namespace App\Services;

use App\Enums\PrescriptionStatus;
use App\Enums\VisitStatus;
use App\Models\Dispensing;
use App\Models\DispensingItem;
use App\Models\Medicine;
use App\Models\PharmacySale;
use App\Models\PharmacySaleItem;
use App\Models\MedicineBatch;
use App\Models\Prescription;
use App\Models\PrescriptionItem;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Dispensing (first-expiry-first-out, partial allowed) and stock changes.
 * medicine_batches.quantity_on_hand is the single source of truth; every change
 * also writes a stock_movements row.
 */
class PharmacyService
{
    /** Quantity already handed out for each prescription item: [item_id => qty]. */
    public function dispensedByItem(int $prescriptionId): array
    {
        return DispensingItem::query()
            ->join('dispensings', 'dispensings.id', '=', 'dispensing_items.dispensing_id')
            ->join('prescription_items', 'prescription_items.id', '=', 'dispensing_items.prescription_item_id')
            ->where('prescription_items.prescription_id', $prescriptionId)
            ->where('dispensings.status', '!=', 'cancelled')
            ->groupBy('dispensing_items.prescription_item_id')
            ->selectRaw('dispensing_items.prescription_item_id as item_id, SUM(dispensing_items.quantity_dispensed) as qty')
            ->pluck('qty', 'item_id')
            ->map(fn ($v) => (float) $v)
            ->all();
    }

    /**
     * @param  array<int, array{item_id:int, quantity:numeric}>  $lines
     */
    public function dispense(Prescription $prescription, array $lines, User $by, ?string $notes = null): Dispensing
    {
        return DB::transaction(function () use ($prescription, $lines, $by, $notes) {
            $prescription = Prescription::whereKey($prescription->id)->lockForUpdate()->firstOrFail();

            if (!in_array($prescription->status->value, PrescriptionStatus::open(), true)) {
                throw ValidationException::withMessages([
                    'lines' => 'This prescription is ' . str_replace('_', ' ', $prescription->status->value) . ' and cannot be dispensed.',
                ]);
            }

            $items = PrescriptionItem::with('medicine')->where('prescription_id', $prescription->id)->get()->keyBy('id');
            $done = $this->dispensedByItem($prescription->id);

            $lines = collect($lines)->filter(fn ($l) => (float) $l['quantity'] > 0)->values();
            if ($lines->isEmpty()) {
                throw ValidationException::withMessages(['lines' => 'Enter a quantity for at least one medicine.']);
            }
            if ($lines->pluck('item_id')->duplicates()->isNotEmpty()) {
                throw ValidationException::withMessages(['lines' => 'A medicine appears twice in the request.']);
            }

            $dispensing = Dispensing::create([
                'prescription_id' => $prescription->id,
                'dispensing_number' => NumberSequence::next('DS', now()->format('Ymd')),
                'dispensed_at' => now(),
                'dispensed_by' => $by->id,
                'status' => 'completed',
                'notes' => $notes,
            ]);

            foreach ($lines as $i => $line) {
                $item = $items->get((int) $line['item_id']);
                if (!$item) {
                    throw ValidationException::withMessages(["lines.$i.quantity" => 'This medicine is not on the prescription.']);
                }
                $qty = round((float) $line['quantity'], 3);
                $remaining = round((float) $item->quantity_prescribed - ($done[$item->id] ?? 0), 3);
                if ($qty > $remaining) {
                    throw ValidationException::withMessages(["lines.$i.quantity" => "Only $remaining left to dispense for {$item->medicine->generic_name}."]);
                }

                $this->takeFromBatches($item, $dispensing, $qty, $by, $i);
                $done[$item->id] = ($done[$item->id] ?? 0) + $qty;
            }

            $complete = $items->every(fn ($it) => round((float) $it->quantity_prescribed - ($done[$it->id] ?? 0), 3) <= 0);
            $dispensing->update(['status' => $complete ? 'completed' : 'partially_completed']);
            $prescription->update(['status' => $complete ? PrescriptionStatus::DISPENSED : PrescriptionStatus::PARTIALLY_DISPENSED]);

            if ($complete) {
                $visit = $prescription->consultation->visit;
                $stillOpen = Prescription::whereHas('consultation', fn ($q) => $q->where('visit_id', $visit->id))
                    ->whereIn('status', PrescriptionStatus::open())
                    ->exists();
                if (!$stillOpen && $visit->status === VisitStatus::AWAITING_PHARMACY) {
                    $visit->update(['status' => VisitStatus::COMPLETED]);
                }
            }

            return $dispensing;
        });
    }

    /** FEFO: earliest expiry first; never touches expired batches. */
    private function takeFromBatches(PrescriptionItem $item, Dispensing $dispensing, float $qty, User $by, int $lineIndex): void
    {
        $batches = MedicineBatch::where('medicine_id', $item->medicine_id)
            ->where('quantity_on_hand', '>', 0)
            ->notExpired()
            ->orderByRaw('expiry_date IS NULL')
            ->orderBy('expiry_date')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        $available = round((float) $batches->sum('quantity_on_hand'), 3);
        if ($available < $qty) {
            throw ValidationException::withMessages(["lines.$lineIndex.quantity" => "Not enough in-date stock of {$item->medicine->generic_name} (available: $available)."]);
        }

        $price = (float) $item->medicine->default_sale_price;
        $left = $qty;
        foreach ($batches as $batch) {
            if ($left <= 0) {
                break;
            }
            $take = min($left, (float) $batch->quantity_on_hand);
            $batch->decrement('quantity_on_hand', $take);

            DispensingItem::create([
                'dispensing_id' => $dispensing->id,
                'prescription_item_id' => $item->id,
                'batch_id' => $batch->id,
                'quantity_dispensed' => $take,
                'unit_price' => $price,
                'line_total' => round($take * $price, 2),
            ]);
            StockMovement::create([
                'medicine_id' => $item->medicine_id,
                'batch_id' => $batch->id,
                'movement_type' => 'dispense_out',
                'reference_type' => 'dispensing',
                'reference_id' => $dispensing->id,
                'quantity_out' => $take,
                'unit_cost' => $batch->unit_cost,
                'movement_at' => now(),
                'performed_by' => $by->id,
            ]);
            $left = round($left - $take, 3);
        }
    }

    /** Add stock: creates the batch, or tops up an existing batch of the same medicine and number. */
    public function receiveStock(Medicine $medicine, array $data, User $by): MedicineBatch
    {
        return DB::transaction(function () use ($medicine, $data, $by) {
            $batch = MedicineBatch::where('medicine_id', $medicine->id)
                ->where('batch_number', $data['batch_number'])
                ->lockForUpdate()
                ->first();

            if ($batch) {
                $sameExpiry = ($batch->expiry_date?->toDateString()) === ($data['expiry_date'] ?? null);
                if (!$sameExpiry) {
                    throw ValidationException::withMessages(['batch_number' => 'This batch number already exists with a different expiry date.']);
                }
                $batch->update([
                    'quantity_received' => $batch->quantity_received + $data['quantity'],
                    'quantity_on_hand' => $batch->quantity_on_hand + $data['quantity'],
                    'unit_cost' => $data['unit_cost'],
                ]);
            } else {
                $batch = MedicineBatch::create([
                    'purchase_item_id' => $data['purchase_item_id'] ?? null,
                    'medicine_id' => $medicine->id,
                    'batch_number' => $data['batch_number'],
                    'manufacture_date' => $data['manufacture_date'] ?? null,
                    'expiry_date' => $data['expiry_date'] ?? null,
                    'quantity_received' => $data['quantity'],
                    'quantity_on_hand' => $data['quantity'],
                    'unit_cost' => $data['unit_cost'],
                ]);
            }

            StockMovement::create([
                'medicine_id' => $medicine->id,
                'batch_id' => $batch->id,
                'movement_type' => 'purchase_in',
                'reference_type' => isset($data['purchase_id']) ? 'purchase' : null,
                'reference_id' => $data['purchase_id'] ?? null,
                'quantity_in' => $data['quantity'],
                'unit_cost' => $data['unit_cost'],
                'movement_at' => now(),
                'performed_by' => $by->id,
                'notes' => $data['notes'] ?? 'Stock received',
            ]);

            return $batch;
        });
    }

    /** Correct a batch (count difference, damage, expiry write-off). $delta is signed. */
    public function adjustBatch(MedicineBatch $batch, float $delta, string $type, string $reason, User $by): MedicineBatch
    {
        return DB::transaction(function () use ($batch, $delta, $type, $reason, $by) {
            $batch = MedicineBatch::whereKey($batch->id)->lockForUpdate()->firstOrFail();

            if ($delta == 0.0) {
                throw ValidationException::withMessages(['quantity' => 'The change cannot be zero.']);
            }
            if ($batch->quantity_on_hand + $delta < 0) {
                throw ValidationException::withMessages(['quantity' => "Only {$batch->quantity_on_hand} on hand in this batch."]);
            }

            $batch->update(['quantity_on_hand' => $batch->quantity_on_hand + $delta]);

            StockMovement::create([
                'medicine_id' => $batch->medicine_id,
                'batch_id' => $batch->id,
                'movement_type' => $type,
                'quantity_in' => $delta > 0 ? $delta : 0,
                'quantity_out' => $delta < 0 ? -$delta : 0,
                'unit_cost' => $batch->unit_cost,
                'movement_at' => now(),
                'performed_by' => $by->id,
                'notes' => $reason,
            ]);

            return $batch;
        });
    }

    /**
     * Walk-in sale: FEFO deduction, one sale_items row per batch used.
     *
     * @param  array<int, array{medicine_id:int, quantity:numeric}>  $lines
     */
    public function sell(array $lines, array $header, User $by): PharmacySale
    {
        return DB::transaction(function () use ($lines, $header, $by) {
            $sale = PharmacySale::create([
                'sale_number' => NumberSequence::next('SL', now()->format('Ymd')),
                'patient_id' => $header['patient_id'] ?? null,
                'customer_name' => $header['customer_name'] ?? null,
                'customer_phone' => $header['customer_phone'] ?? null,
                'sale_at' => now(),
                'status' => 'completed',
                'created_by' => $by->id,
                'notes' => $header['notes'] ?? null,
            ]);

            $subtotal = 0.0;
            $merged = collect($lines)->groupBy('medicine_id')->map(fn ($g) => round($g->sum(fn ($l) => (float) $l['quantity']), 3));

            foreach ($merged->keys()->values() as $i => $medicineId) {
                $qty = $merged[$medicineId];
                $medicine = Medicine::find($medicineId);
                if (!$medicine || !$medicine->is_active) {
                    throw ValidationException::withMessages(["items.$i.medicine_id" => 'This medicine is not available for sale.']);
                }
                if ($medicine->is_prescription_required) {
                    throw ValidationException::withMessages(["items.$i.medicine_id" => "{$medicine->generic_name} needs a prescription. Dispense it from the prescription queue."]);
                }

                $batches = MedicineBatch::where('medicine_id', $medicine->id)->where('quantity_on_hand', '>', 0)->notExpired()
                    ->orderByRaw('expiry_date IS NULL')->orderBy('expiry_date')->orderBy('id')->lockForUpdate()->get();
                $available = round((float) $batches->sum('quantity_on_hand'), 3);
                if ($available < $qty) {
                    throw ValidationException::withMessages(["items.$i.quantity" => "Only $available of {$medicine->generic_name} in stock."]);
                }

                $price = (float) $medicine->default_sale_price;
                $left = $qty;
                foreach ($batches as $batch) {
                    if ($left <= 0) {
                        break;
                    }
                    $take = min($left, (float) $batch->quantity_on_hand);
                    $batch->decrement('quantity_on_hand', $take);
                    $line = round($take * $price, 2);
                    $subtotal += $line;
                    PharmacySaleItem::create([
                        'sale_id' => $sale->id, 'medicine_id' => $medicine->id, 'batch_id' => $batch->id,
                        'quantity' => $take, 'unit_price' => $price, 'line_total' => $line,
                    ]);
                    StockMovement::create([
                        'medicine_id' => $medicine->id, 'batch_id' => $batch->id, 'movement_type' => 'sale_out',
                        'reference_type' => 'pharmacy_sale', 'reference_id' => $sale->id, 'quantity_out' => $take,
                        'unit_cost' => $batch->unit_cost, 'movement_at' => now(), 'performed_by' => $by->id,
                    ]);
                    $left = round($left - $take, 3);
                }
            }

            $discount = min((float) ($header['discount_amount'] ?? 0), $subtotal);
            $sale->update(['subtotal' => round($subtotal, 2), 'discount_amount' => round($discount, 2), 'total_amount' => round($subtotal - $discount, 2)]);

            return $sale;
        });
    }

    /** Void a completed sale and put the stock back into the batches it came from. */
    public function cancelSale(PharmacySale $sale, string $reason, User $by): PharmacySale
    {
        return DB::transaction(function () use ($sale, $reason, $by) {
            $sale = PharmacySale::whereKey($sale->id)->lockForUpdate()->firstOrFail();
            if ($sale->status !== 'completed') {
                throw ValidationException::withMessages(['reason' => 'Only completed sales can be cancelled.']);
            }
            foreach ($sale->items()->get() as $item) {
                MedicineBatch::whereKey($item->batch_id)->lockForUpdate()->first()?->increment('quantity_on_hand', (float) $item->quantity);
                StockMovement::create([
                    'medicine_id' => $item->medicine_id, 'batch_id' => $item->batch_id, 'movement_type' => 'return_in',
                    'reference_type' => 'pharmacy_sale', 'reference_id' => $sale->id, 'quantity_in' => $item->quantity,
                    'movement_at' => now(), 'performed_by' => $by->id, 'notes' => "Sale {$sale->sale_number} cancelled: $reason",
                ]);
            }
            $sale->update(['status' => 'cancelled', 'notes' => trim(($sale->notes ? $sale->notes . ' | ' : '') . "Cancelled: $reason")]);

            return $sale;
        });
    }
}

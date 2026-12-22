<?php

namespace App\Http\Controllers\Api;

use App\Models\Medicine;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Services\NumberSequence;
use App\Services\PharmacyService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Purchase orders. Stock only changes when a purchase is received. */
class PurchaseController extends BaseController
{
    protected $model = Purchase::class;

    public function __construct(private PharmacyService $pharmacy)
    {
    }

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100', 'status' => 'nullable|in:draft,received,cancelled',
            'supplier_id' => 'nullable|integer', 'date_from' => 'nullable|date', 'date_to' => 'nullable|date|after_or_equal:date_from',
        ]);

        $query = Purchase::with('supplier:id,supplier_name')->withCount('items')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('supplier_id'), fn ($q) => $q->where('supplier_id', $request->input('supplier_id')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('purchase_date', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('purchase_date', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('purchase_number', 'like', $like)->orWhere('supplier_invoice_number', 'like', $like)
                    ->orWhereHas('supplier', fn ($s) => $s->where('supplier_name', 'like', $like)));
            })
            ->orderByDesc('purchase_date')->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    public function show($id)
    {
        $purchase = Purchase::with(['supplier', 'creator:id,name', 'receiver:id,name', 'items.medicine:id,unit_id,generic_name,brand_name,strength,medicine_code', 'items.medicine.unit:id,abbreviation'])->find($id);

        return $purchase ? $this->successResponse($purchase) : $this->notFoundResponse('Purchase not found');
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $purchase = DB::transaction(function () use ($data, $request) {
            $purchase = Purchase::create([
                'supplier_id' => $data['supplier_id'],
                'purchase_number' => NumberSequence::next('PO', now()->format('Ymd')),
                'status' => 'draft',
                'created_by' => $request->user()->id,
            ] + $this->header($data));
            $this->syncItems($purchase, $data);

            return $purchase;
        });
        $this->logActivity("Purchase {$purchase->purchase_number} created", $purchase, [], 'created', 'purchases');

        return $this->createdResponse($purchase->load('supplier:id,supplier_name'));
    }

    public function update(Request $request, $id)
    {
        $purchase = Purchase::find($id);
        if (!$purchase) {
            return $this->notFoundResponse('Purchase not found');
        }
        if ($purchase->status !== 'draft') {
            return $this->validationErrorResponse(['purchase' => ['Only a draft purchase can be edited.']]);
        }
        $data = $this->validated($request, $purchase->id);
        DB::transaction(function () use ($purchase, $data) {
            $purchase->update(['supplier_id' => $data['supplier_id']] + $this->header($data));
            $purchase->items()->delete();
            $this->syncItems($purchase, $data);
        });
        $this->logActivity("Purchase {$purchase->purchase_number} updated", $purchase, [], 'updated', 'purchases');

        return $this->successResponse($purchase->fresh('supplier:id,supplier_name'), 'Purchase updated');
    }

    /** Put the goods on the shelf: creates/tops-up the batches and writes the stock ledger. */
    public function receive(Request $request, $id)
    {
        $purchase = DB::transaction(function () use ($id, $request) {
            $purchase = Purchase::with('items')->lockForUpdate()->find($id);
            if (!$purchase) {
                abort(404, 'Purchase not found');
            }
            if ($purchase->status !== 'draft') {
                throw ValidationException::withMessages(['purchase' => 'This purchase is already ' . $purchase->status . '.']);
            }
            foreach ($purchase->items as $item) {
                if (!$item->expiry_date || $item->expiry_date->lte(today())) {
                    throw ValidationException::withMessages(['purchase' => "Batch {$item->batch_number} has no future expiry date, so it cannot be received."]);
                }
                $this->pharmacy->receiveStock(Medicine::findOrFail($item->medicine_id), [
                    'batch_number' => $item->batch_number,
                    'manufacture_date' => $item->manufacture_date?->toDateString(),
                    'expiry_date' => $item->expiry_date->toDateString(),
                    'quantity' => (float) $item->quantity,
                    'unit_cost' => (float) $item->unit_cost,
                    'purchase_item_id' => $item->id,
                    'purchase_id' => $purchase->id,
                    'notes' => "Purchase {$purchase->purchase_number}",
                ], $request->user());
            }
            $purchase->update(['status' => 'received', 'received_at' => now(), 'received_by' => $request->user()->id]);

            return $purchase;
        });
        $this->logActivity("Purchase {$purchase->purchase_number} received", $purchase, ['total' => $purchase->total_amount], 'received', 'purchases');

        return $this->successResponse($purchase, 'Purchase received — stock updated');
    }

    public function cancel(Request $request, $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);
        $purchase = Purchase::find($id);
        if (!$purchase) {
            return $this->notFoundResponse('Purchase not found');
        }
        if ($purchase->status !== 'draft') {
            return $this->validationErrorResponse(['reason' => ['Only a draft purchase can be cancelled.']]);
        }
        $purchase->update(['status' => 'cancelled', 'notes' => trim(($purchase->notes ? $purchase->notes . ' | ' : '') . 'Cancelled: ' . $data['reason'])]);
        $this->logActivity("Purchase {$purchase->purchase_number} cancelled", $purchase, ['reason' => $data['reason']], 'cancelled', 'purchases');

        return $this->successResponse($purchase, 'Purchase cancelled');
    }

    private function validated(Request $request, ?int $ignoreId = null): array
    {
        $data = $request->validate([
            // Inactive suppliers and medicines cannot be used on a purchase.
            'supplier_id' => ['required', 'integer', \Illuminate\Validation\Rule::exists('suppliers', 'id')->where('is_active', true)->whereNull('deleted_at')],
            // One supplier invoice is entered once (cancelled purchases don't count).
            'supplier_invoice_number' => ['nullable', 'string', 'max:80', \Illuminate\Validation\Rule::unique('purchases', 'supplier_invoice_number')
                ->where('supplier_id', $request->input('supplier_id'))->where(fn ($q) => $q->where('status', '!=', 'cancelled'))->ignore($ignoreId)],
            'purchase_date' => 'required|date|before_or_equal:today',
            'discount_amount' => 'nullable|numeric|min:0|max:99999999',
            'tax_amount' => 'nullable|numeric|min:0|max:99999999',
            'notes' => 'nullable|string|max:1000',
            'items' => 'required|array|min:1|max:100',
            'items.*.medicine_id' => ['required', 'integer', \Illuminate\Validation\Rule::exists('medicines', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'items.*.batch_number' => 'required|string|max:80',
            'items.*.manufacture_date' => 'nullable|date',
            'items.*.expiry_date' => 'required|date|after:today',
            'items.*.quantity' => 'required|numeric|gt:0|max:9999999',
            'items.*.unit_cost' => 'required|numeric|min:0|max:9999999',
        ], [
            'items.required' => 'Add at least one medicine.',
            'supplier_id.exists' => 'This supplier is inactive or no longer exists.',
            'items.*.medicine_id.exists' => 'This medicine is inactive or no longer exists.',
            'items.*.expiry_date.after' => 'Expiry must be in the future.',
            'supplier_invoice_number.unique' => 'This supplier invoice number is already recorded on another purchase.',
        ], [
            'supplier_id' => 'supplier',
            'items.*.medicine_id' => 'medicine',
            'items.*.batch_number' => 'batch number',
            'items.*.manufacture_date' => 'manufacture date',
            'items.*.expiry_date' => 'expiry date',
            'items.*.quantity' => 'quantity',
            'items.*.unit_cost' => 'unit cost',
        ]);

        // The same medicine and batch must not be entered on two lines.
        $seen = [];
        foreach ($data['items'] as $i => $item) {
            $key = $item['medicine_id'] . '|' . mb_strtolower(trim($item['batch_number']));
            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["items.$i.batch_number" => 'This medicine and batch is already on line ' . ($seen[$key] + 1) . '.']);
            }
            $seen[$key] = $i;
        }

        return $data;
    }

    private function header(array $data): array
    {
        $subtotal = collect($data['items'])->sum(fn ($i) => round((float) $i['quantity'] * (float) $i['unit_cost'], 2));
        $discount = min((float) ($data['discount_amount'] ?? 0), $subtotal);
        $tax = (float) ($data['tax_amount'] ?? 0);

        return [
            'supplier_invoice_number' => $data['supplier_invoice_number'] ?? null,
            'purchase_date' => $data['purchase_date'],
            'discount_amount' => $discount,
            'tax_amount' => $tax,
            'subtotal' => $subtotal,
            'total_amount' => round($subtotal - $discount + $tax, 2),
            'notes' => $data['notes'] ?? null,
        ];
    }

    private function syncItems(Purchase $purchase, array $data): void
    {
        foreach ($data['items'] as $i) {
            PurchaseItem::create([
                'purchase_id' => $purchase->id,
                'medicine_id' => $i['medicine_id'],
                'batch_number' => $i['batch_number'],
                'manufacture_date' => $i['manufacture_date'] ?? null,
                'expiry_date' => $i['expiry_date'],
                'quantity' => $i['quantity'],
                'unit_cost' => $i['unit_cost'],
                'line_total' => round((float) $i['quantity'] * (float) $i['unit_cost'], 2),
            ]);
        }
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Models\Medicine;
use App\Models\MedicineBatch;
use App\Models\StockMovement;
use App\Services\PharmacyService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventoryController extends BaseController
{
    protected $model = MedicineBatch::class;

    public function __construct(private PharmacyService $pharmacy)
    {
    }

    /** Headline numbers + the medicines that need attention. */
    public function summary()
    {
        $inDate = fn ($q) => $q->where(fn ($w) => $w->whereNull('expiry_date')->orWhere('expiry_date', '>=', today()));

        $meds = Medicine::where('is_active', true)
            ->withSum(['batches as available_stock' => $inDate], 'quantity_on_hand')
            ->get(['id', 'generic_name', 'brand_name', 'strength', 'medicine_code', 'reorder_level', 'unit_id']);

        $out = $meds->filter(fn ($m) => (float) $m->available_stock <= 0);
        $low = $meds->filter(fn ($m) => (float) $m->available_stock > 0 && (float) $m->reorder_level > 0 && (float) $m->available_stock <= (float) $m->reorder_level);

        $expiring = MedicineBatch::with('medicine:id,generic_name,brand_name,strength')
            ->where('quantity_on_hand', '>', 0)->whereNotNull('expiry_date')
            ->whereBetween('expiry_date', [today(), today()->addDays(90)])
            ->orderBy('expiry_date')->limit(8)->get();
        $expired = MedicineBatch::where('quantity_on_hand', '>', 0)->where('expiry_date', '<', today())->count();

        $value = (float) DB::table('medicine_batches')->selectRaw('COALESCE(SUM(quantity_on_hand * unit_cost),0) as v')->value('v');

        return $this->successResponse([
            'medicines' => $meds->count(),
            'out_of_stock' => $out->count(),
            'low_stock' => $low->count(),
            'expiring_90_days' => MedicineBatch::where('quantity_on_hand', '>', 0)->whereBetween('expiry_date', [today(), today()->addDays(90)])->count(),
            'expired_with_stock' => $expired,
            'stock_value' => round($value, 2),
            'low_list' => $low->take(8)->values(),
            'expiring_list' => $expiring,
        ]);
    }

    /** Batches with stock (or all with ?all=1). */
    public function batches(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'medicine_id' => 'nullable|integer',
            'filter' => 'nullable|in:in_stock,expiring,expired,empty',
        ]);

        $query = MedicineBatch::with(['medicine:id,unit_id,medicine_code,generic_name,brand_name,strength', 'medicine.unit:id,abbreviation'])
            ->when($request->filled('medicine_id'), fn ($q) => $q->where('medicine_id', $request->input('medicine_id')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('batch_number', 'like', $like)
                    ->orWhereHas('medicine', fn ($m) => $m->where('generic_name', 'like', $like)->orWhere('brand_name', 'like', $like)->orWhere('medicine_code', 'like', $like)));
            })
            ->when($request->input('filter', 'in_stock') === 'in_stock', fn ($q) => $q->where('quantity_on_hand', '>', 0))
            ->when($request->input('filter') === 'expiring', fn ($q) => $q->where('quantity_on_hand', '>', 0)->whereBetween('expiry_date', [today(), today()->addDays(90)]))
            ->when($request->input('filter') === 'expired', fn ($q) => $q->where('quantity_on_hand', '>', 0)->where('expiry_date', '<', today()))
            ->when($request->input('filter') === 'empty', fn ($q) => $q->where('quantity_on_hand', '<=', 0))
            ->orderByRaw('expiry_date IS NULL')->orderBy('expiry_date')->orderBy('id');

        return $this->paginateResponse($query, $request);
    }

    public function receive(Request $request)
    {
        $data = $request->validate([
            'medicine_id' => ['required', 'integer', \Illuminate\Validation\Rule::exists('medicines', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'batch_number' => 'required|string|max:80',
            'manufacture_date' => 'nullable|date',
            'expiry_date' => 'required|date|after:today',
            'quantity' => 'required|numeric|gt:0|max:9999999',
            'unit_cost' => 'required|numeric|min:0|max:9999999',
            'notes' => 'nullable|string|max:255',
        ]);
        if (!empty($data['manufacture_date']) && $data['manufacture_date'] > $data['expiry_date']) {
            return $this->validationErrorResponse(['manufacture_date' => ['Manufacture date must be before the expiry date.']]);
        }

        $medicine = Medicine::findOrFail($data['medicine_id']);
        $batch = $this->pharmacy->receiveStock($medicine, $data, $request->user());

        $this->logActivity("Received {$data['quantity']} of {$medicine->generic_name} (batch {$batch->batch_number})", $batch, ['quantity' => $data['quantity']], 'stock_in', 'inventory');

        return $this->createdResponse($batch->load('medicine:id,generic_name'), 'Stock received');
    }

    public function adjust(Request $request, int $id)
    {
        $data = $request->validate([
            'quantity' => 'required|numeric|max:9999999|min:-9999999',
            'type' => 'required|in:adjustment_in,adjustment_out,expired_out',
            'reason' => 'required|string|min:3|max:255',
        ]);
        $batch = MedicineBatch::find($id);
        if (!$batch) {
            return $this->notFoundResponse('Batch not found');
        }

        // The sign follows the type, so the user only types a positive number.
        $qty = abs((float) $data['quantity']);
        $delta = $data['type'] === 'adjustment_in' ? $qty : -$qty;
        $batch = $this->pharmacy->adjustBatch($batch, $delta, $data['type'], $data['reason'], $request->user());

        $this->logActivity("Stock adjusted ({$data['type']}) for batch {$batch->batch_number}", $batch, ['delta' => $delta, 'reason' => $data['reason']], 'stock_adjusted', 'inventory');

        return $this->successResponse($batch, 'Stock updated');
    }

    public function movements(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'type' => 'nullable|string|max:20',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
        ]);

        $query = StockMovement::with(['medicine:id,generic_name,brand_name,strength,unit_id', 'medicine.unit:id,abbreviation', 'batch:id,batch_number', 'performer:id,name'])
            ->when($request->filled('type'), fn ($q) => $q->where('movement_type', $request->input('type')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('movement_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('movement_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->whereHas('medicine', fn ($m) => $m->where('generic_name', 'like', $like)->orWhere('brand_name', 'like', $like));
            })
            ->orderByDesc('movement_at')->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }
}

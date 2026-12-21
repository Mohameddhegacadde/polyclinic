<?php

namespace App\Http\Controllers\Api;

use App\Models\PharmacySale;
use App\Services\BillingService;
use App\Services\PharmacyService;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;

/** Walk-in sales (no prescription). */
class PharmacySaleController extends BaseController
{
    protected $model = PharmacySale::class;

    public function __construct(private PharmacyService $pharmacy, private BillingService $billing)
    {
    }

    public function index(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100', 'status' => 'nullable|in:completed,cancelled', 'date_from' => 'nullable|date', 'date_to' => 'nullable|date|after_or_equal:date_from']);

        $query = PharmacySale::with(['patient:id,patient_number,full_name', 'creator:id,name'])->withCount('items')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('sale_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('sale_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('sale_number', 'like', $like)->orWhere('customer_name', 'like', $like)->orWhere('customer_phone', 'like', $like)
                    ->orWhereHas('patient', fn ($p) => $p->where('full_name', 'like', $like)));
            })
            ->orderByDesc('sale_at')->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    public function show($id)
    {
        $sale = PharmacySale::with(['patient:id,patient_number,full_name', 'creator:id,name', 'items.medicine:id,unit_id,generic_name,brand_name,strength', 'items.medicine.unit:id,abbreviation', 'items.batch:id,batch_number,expiry_date'])->find($id);

        return $sale ? $this->successResponse($sale) : $this->notFoundResponse('Sale not found');
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['nullable', 'integer', \Illuminate\Validation\Rule::exists('patients', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'customer_name' => 'nullable|string|max:150',
            'customer_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+()\\-\\s]{6,30}$/'],
            'discount_amount' => 'nullable|numeric|min:0|max:99999999',
            'notes' => 'nullable|string|max:255',
            'payment_method' => 'nullable|in:cash,card,mobile_money,bank_transfer,other',
            'items' => 'required|array|min:1|max:60',
            'items.*.medicine_id' => 'required|integer|distinct|exists:medicines,id',
            'items.*.quantity' => 'required|numeric|gt:0|max:9999999',
        ], ['items.required' => 'Add at least one medicine.', 'customer_phone.regex' => 'Enter a valid phone number.']);

        $sale = DB::transaction(function () use ($data, $request) {
            $sale = $this->pharmacy->sell($data['items'], $data, $request->user());
            $this->billing->invoiceSale($sale, $data['payment_method'] ?? 'cash', $request->user());

            return $sale;
        });
        $this->logActivity("Sale {$sale->sale_number} completed", $sale, ['total' => $sale->total_amount], 'sold', 'pharmacy');

        return $this->createdResponse($sale->load('items'), 'Sale completed');
    }

    public function cancel(Request $request, $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);
        $sale = PharmacySale::find($id);
        if (!$sale) {
            return $this->notFoundResponse('Sale not found');
        }
        $sale = DB::transaction(function () use ($sale, $data, $request) {
            $sale = $this->pharmacy->cancelSale($sale, $data['reason'], $request->user());
            $this->billing->cancelSaleInvoice($sale, $data['reason'], $request->user());

            return $sale;
        });
        $this->logActivity("Sale {$sale->sale_number} cancelled", $sale, ['reason' => $data['reason']], 'cancelled', 'pharmacy');

        return $this->successResponse($sale, 'Sale cancelled — stock returned');
    }
}

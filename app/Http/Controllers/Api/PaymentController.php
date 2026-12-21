<?php

namespace App\Http\Controllers\Api;

use App\Models\Payment;
use App\Services\BillingService;
use Illuminate\Http\Request;

class PaymentController extends BaseController
{
    protected $model = Payment::class;

    public function __construct(private BillingService $billing)
    {
    }

    public function index(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100', 'status' => 'nullable|in:completed,reversed', 'method' => 'nullable|string|max:20', 'date_from' => 'nullable|date', 'date_to' => 'nullable|date|after_or_equal:date_from']);

        $query = Payment::with(['receiver:id,name', 'allocations.invoice:id,invoice_number,patient_id', 'allocations.invoice.patient:id,patient_number,full_name'])
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('method'), fn ($q) => $q->where('payment_method', $request->input('method')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('payment_date', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('payment_date', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('receipt_number', 'like', $like)->orWhere('transaction_reference', 'like', $like)
                    ->orWhereHas('allocations.invoice', fn ($i) => $i->where('invoice_number', 'like', $like)));
            })
            ->orderByDesc('payment_date')->orderByDesc('id');

        $totals = (clone $query)->where('status', 'completed')->sum('amount');
        $page = $query->paginate(min((int) $request->input('per_page', 15), 100));

        return response()->json(array_merge($page->toArray(), ['total_collected' => (float) $totals]));
    }

    public function reverse(Request $request, $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);
        $payment = Payment::find($id);
        if (! $payment) {
            return $this->notFoundResponse('Payment not found');
        }
        $payment = $this->billing->reversePayment($payment, $data['reason'], $request->user());
        $this->logActivity("Payment {$payment->receipt_number} reversed", $payment, ['reason' => $data['reason']], 'reversed', 'finance');

        return $this->successResponse($payment, 'Payment reversed');
    }
}

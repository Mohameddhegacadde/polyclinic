<?php

namespace App\Http\Controllers\Api;

use App\Models\Invoice;
use App\Models\PatientVisit;
use App\Services\BillingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InvoiceController extends BaseController
{
    protected $model = Invoice::class;

    public function __construct(private BillingService $billing)
    {
    }

    private const PAID = '(select coalesce(sum(a.allocated_amount),0) from payment_allocations a join payments p on p.id = a.payment_id where a.invoice_id = invoices.id and p.status = \'completed\')';

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100', 'status' => 'nullable|in:issued,partially_paid,paid,void',
            'type' => 'nullable|in:visit,prescription,pharmacy_sale,other', 'outstanding' => 'nullable|boolean',
            'patient_id' => 'nullable|integer', 'date_from' => 'nullable|date', 'date_to' => 'nullable|date|after_or_equal:date_from',
        ]);

        $query = Invoice::query()->select('invoices.*')->selectRaw(self::PAID . ' as paid_amount')
            ->with('patient:id,patient_number,full_name')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('type'), fn ($q) => $q->where('invoice_type', $request->input('type')))
            ->when($request->filled('patient_id'), fn ($q) => $q->where('patient_id', $request->integer('patient_id')))
            ->when($request->boolean('outstanding'), fn ($q) => $q->whereIn('status', ['issued', 'partially_paid']))
            ->when($request->filled('date_from'), fn ($q) => $q->where('issued_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('issued_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('invoice_number', 'like', $like)->orWhereHas('patient', fn ($p) => $p->where('full_name', 'like', $like)->orWhere('patient_number', 'like', $like)));
            })
            ->orderByDesc('issued_at')->orderByDesc('id');

        $page = $query->paginate(min((int) $request->input('per_page', 15), 100));
        $page->getCollection()->transform(function ($i) {
            $i->setAttribute('balance', $i->status === 'void' ? 0 : round((float) $i->total_amount - (float) $i->paid_amount, 2));

            return $i;
        });

        return response()->json($page);
    }

    public function show($id)
    {
        $invoice = Invoice::with(['patient:id,patient_number,full_name,phone', 'items', 'creator:id,name', 'allocations.payment.receiver:id,name'])->find($id);
        if (! $invoice) {
            return $this->notFoundResponse('Invoice not found');
        }
        $paid = $invoice->paidAmount();
        $invoice->setAttribute('paid_amount', $paid);
        $invoice->setAttribute('balance', $invoice->status === 'void' ? 0 : round((float) $invoice->total_amount - $paid, 2));

        return $this->successResponse($invoice);
    }

    /** Recent non-cancelled visits that have no live invoice yet (for "bill a visit"). */
    public function billableVisits(Request $request)
    {
        $q = trim((string) $request->input('q'));
        $visits = PatientVisit::query()->with('patient:id,patient_number,full_name')
            ->where('status', '!=', 'cancelled')
            ->whereNotExists(fn ($s) => $s->select(DB::raw(1))->from('invoices')->whereColumn('invoices.visit_id', 'patient_visits.id')->where('invoices.status', '!=', 'void'))
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('visit_number', 'like', "%{$q}%")->orWhereHas('patient', fn ($p) => $p->where('full_name', 'like', "%{$q}%")->orWhere('patient_number', 'like', "%{$q}%"))))
            ->orderByDesc('visit_at')->limit(15)->get(['id', 'patient_id', 'visit_number', 'visit_at', 'status']);

        return $this->successResponse($visits);
    }

    public function visitDraft($visitId)
    {
        $visit = PatientVisit::with('patient:id,patient_number,full_name')->find($visitId);
        if (! $visit) {
            return $this->notFoundResponse('Visit not found');
        }

        return $this->successResponse($this->billing->visitDraft($visit) + ['visit' => $visit]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => ['nullable', 'integer', \Illuminate\Validation\Rule::exists('patients', 'id')->where('is_active', true)->whereNull('deleted_at')],
            'visit_id' => 'nullable|integer|exists:patient_visits,id',
            'invoice_type' => 'required|in:visit,prescription,pharmacy_sale,other',
            'due_date' => 'nullable|date',
            'discount_amount' => 'nullable|numeric|min:0|max:99999999',
            'tax_amount' => 'nullable|numeric|min:0|max:99999999',
            'notes' => 'nullable|string|max:255',
            'items' => 'required|array|min:1|max:80',
            'items.*.item_type' => 'required|in:consultation,medicine,procedure,registration,other',
            'items.*.description' => 'required|string|max:255',
            'items.*.medicine_id' => 'nullable|integer|exists:medicines,id',
            'items.*.dispensing_id' => 'nullable|integer|distinct|exists:dispensings,id',
            'items.*.quantity' => 'required|numeric|gt:0|max:9999999',
            'items.*.unit_price' => 'required|numeric|min:0|max:99999999',
        ], ['items.required' => 'Add at least one line.', 'items.*.description.required' => 'Describe this line.']);

        // A dispensing is billed once: reject one already on a non-void invoice.
        foreach ($data['items'] as $i => $item) {
            if (! empty($item['dispensing_id']) && \App\Models\InvoiceItem::where('dispensing_id', $item['dispensing_id'])
                ->whereIn('invoice_id', Invoice::where('status', '!=', 'void')->select('id'))->exists()) {
                return $this->validationErrorResponse(["items.$i.dispensing_id" => ['These dispensed medicines are already billed on another invoice.']]);
            }
        }

        if (empty($data['patient_id']) && empty($data['visit_id'])) {
            $data['patient_id'] = null;
        }
        if (! empty($data['visit_id']) && empty($data['patient_id'])) {
            $data['patient_id'] = PatientVisit::whereKey($data['visit_id'])->value('patient_id');
        }

        $invoice = $this->billing->create($data, $request->user());
        $this->logActivity("Invoice {$invoice->invoice_number} created", $invoice, ['total' => $invoice->total_amount], 'created', 'finance');

        return $this->createdResponse($invoice->load('items'), 'Invoice created');
    }

    public function pay(Request $request, $id)
    {
        $data = $request->validate([
            'amount' => 'required|numeric|gt:0|max:99999999',
            'payment_method' => 'required|in:' . implode(',', BillingService::METHODS),
            'transaction_reference' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:255',
        ]);
        $invoice = Invoice::find($id);
        if (! $invoice) {
            return $this->notFoundResponse('Invoice not found');
        }
        $payment = $this->billing->pay($invoice, (float) $data['amount'], $data['payment_method'], $data['transaction_reference'] ?? null, $data['notes'] ?? null, $request->user());
        $this->logActivity("Payment {$payment->receipt_number} recorded for {$invoice->invoice_number}", $payment, ['amount' => $payment->amount], 'paid', 'finance');

        return $this->createdResponse($payment, 'Payment recorded');
    }

    public function void(Request $request, $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);
        $invoice = Invoice::find($id);
        if (! $invoice) {
            return $this->notFoundResponse('Invoice not found');
        }
        $invoice = $this->billing->void($invoice, $data['reason'], $request->user());
        $this->logActivity("Invoice {$invoice->invoice_number} voided", $invoice, ['reason' => $data['reason']], 'voided', 'finance');

        return $this->successResponse($invoice, 'Invoice voided');
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class FinanceReportController extends BaseController
{
    public function summary(Request $request)
    {
        $data = $request->validate(['date_from' => 'required|date', 'date_to' => 'required|date|after_or_equal:date_from']);
        $from = Carbon::parse($data['date_from'])->startOfDay();
        $to = Carbon::parse($data['date_to'])->endOfDay();
        if ($from->diffInDays($to) > 366) {
            return $this->errorResponse('Choose a range of one year or less.', [], 422);
        }

        $payments = Payment::where('status', 'completed')->whereBetween('payment_date', [$from, $to]);
        $expenses = Expense::where('status', 'posted')->whereBetween('expense_date', [$from, $to]);
        $invoices = Invoice::where('status', '!=', 'void')->whereBetween('issued_at', [$from, $to]);

        $collected = (float) (clone $payments)->sum('amount');
        $spent = (float) (clone $expenses)->sum('amount');

        $paidSub = '(select coalesce(sum(a.allocated_amount),0) from payment_allocations a join payments p on p.id=a.payment_id where a.invoice_id=invoices.id and p.status=\'completed\')';
        $open = Invoice::whereIn('status', ['issued', 'partially_paid']);
        $outstanding = (float) (clone $open)->selectRaw("coalesce(sum(total_amount - $paidSub),0) as v")->value('v');

        // Per-day series (every day present)
        $inPerDay = (clone $payments)->selectRaw('DATE(payment_date) d, SUM(amount) v')->groupBy('d')->pluck('v', 'd');
        $outPerDay = (clone $expenses)->selectRaw('DATE(expense_date) d, SUM(amount) v')->groupBy('d')->pluck('v', 'd');
        $series = [];
        for ($d = $from->copy(); $d <= $to; $d->addDay()) {
            $k = $d->toDateString();
            $series[] = ['date' => $k, 'collected' => (float) ($inPerDay[$k] ?? 0), 'expenses' => (float) ($outPerDay[$k] ?? 0)];
        }

        return $this->successResponse([
            'range' => [$from->toDateString(), $to->toDateString()],
            'invoiced' => (float) (clone $invoices)->sum('total_amount'),
            'invoice_count' => (clone $invoices)->count(),
            'collected' => $collected,
            'payment_count' => (clone $payments)->count(),
            'expenses' => $spent,
            'net' => round($collected - $spent, 2),
            'outstanding' => $outstanding,
            'by_method' => (clone $payments)->selectRaw('payment_method m, SUM(amount) v, COUNT(*) c')->groupBy('m')->orderByDesc('v')->get(),
            'by_category' => (clone $expenses)->join('expense_categories', 'expense_categories.id', '=', 'expenses.category_id')
                ->selectRaw('expense_categories.category_name n, SUM(expenses.amount) v, COUNT(*) c')->groupBy('expense_categories.category_name')->orderByDesc('v')->get(),
            'by_type' => (clone $invoices)->selectRaw('invoice_type t, SUM(total_amount) v, COUNT(*) c')->groupBy('t')->orderByDesc('v')->get(),
            'daily' => $series,
            'unpaid' => Invoice::whereIn('status', ['issued', 'partially_paid'])->with('patient:id,full_name,patient_number')
                ->select('invoices.*')->selectRaw("$paidSub as paid_amount")->orderBy('issued_at')->limit(10)->get()
                ->map(fn ($i) => ['id' => $i->id, 'invoice_number' => $i->invoice_number, 'patient' => $i->patient?->full_name ?? 'Walk-in', 'issued_at' => $i->issued_at,
                    'balance' => round((float) $i->total_amount - (float) $i->paid_amount, 2)]),
        ]);
    }
}

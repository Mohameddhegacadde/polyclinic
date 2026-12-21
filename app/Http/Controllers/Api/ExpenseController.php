<?php

namespace App\Http\Controllers\Api;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Services\BillingService;
use App\Services\NumberSequence;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ExpenseController extends BaseController
{
    protected $model = Expense::class;

    public function index(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100', 'category_id' => 'nullable|integer', 'status' => 'nullable|in:posted,void', 'date_from' => 'nullable|date', 'date_to' => 'nullable|date|after_or_equal:date_from']);

        $query = Expense::with(['category:id,category_name', 'recorder:id,name'])
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', $request->integer('category_id')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('expense_date', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('expense_date', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('description', 'like', $like)->orWhere('expense_number', 'like', $like));
            })
            ->orderByDesc('expense_date')->orderByDesc('id');

        $total = (clone $query)->where('status', 'posted')->sum('amount');
        $page = $query->paginate(min((int) $request->input('per_page', 15), 100));

        return response()->json(array_merge($page->toArray(), ['total_posted' => (float) $total]));
    }

    private function rules(): array
    {
        return [
            'category_id' => ['required', 'integer', Rule::exists('expense_categories', 'id')->whereNull('deleted_at')],
            'expense_date' => 'required|date|before_or_equal:today',
            'description' => 'required|string|max:255',
            'amount' => 'required|numeric|gt:0|max:99999999',
            'payment_method' => 'required|in:' . implode(',', BillingService::METHODS),
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        $expense = Expense::create($data + [
            'expense_number' => NumberSequence::next('EX', now()->format('Ymd')),
            'recorded_by' => $request->user()->id, 'status' => 'posted',
        ]);
        $this->logActivity("Expense {$expense->expense_number} recorded", $expense, ['amount' => $expense->amount], 'created', 'finance');

        return $this->createdResponse($expense->load('category:id,category_name'), 'Expense recorded');
    }

    public function update(Request $request, $id)
    {
        $expense = Expense::find($id);
        if (! $expense) {
            return $this->notFoundResponse('Expense not found');
        }
        if ($expense->status === 'void') {
            return $this->errorResponse('A voided expense cannot be edited.', [], 422);
        }
        $expense->update($request->validate($this->rules()));
        $this->logActivity("Expense {$expense->expense_number} updated", $expense, [], 'updated', 'finance');

        return $this->successResponse($expense, 'Expense updated');
    }

    public function void(Request $request, $id)
    {
        $request->validate(['reason' => 'required|string|max:255']);
        $expense = Expense::find($id);
        if (! $expense) {
            return $this->notFoundResponse('Expense not found');
        }
        if ($expense->status === 'void') {
            return $this->errorResponse('This expense is already void.', [], 422);
        }
        $expense->update(['status' => 'void', 'description' => $expense->description . ' [VOID: ' . $request->input('reason') . ']']);
        $this->logActivity("Expense {$expense->expense_number} voided", $expense, ['reason' => $request->input('reason')], 'voided', 'finance');

        return $this->successResponse($expense, 'Expense voided');
    }

    // ---- categories ----
    public function categories()
    {
        return $this->successResponse(ExpenseCategory::withCount('expenses')->orderBy('category_name')->get());
    }

    public function storeCategory(Request $request)
    {
        $data = $request->validate(['category_name' => ['required', 'string', 'max:100', Rule::unique('expense_categories', 'category_name')->whereNull('deleted_at')], 'description' => 'nullable|string|max:255']);

        return $this->createdResponse(ExpenseCategory::create($data), 'Category added');
    }

    public function updateCategory(Request $request, $id)
    {
        $cat = ExpenseCategory::find($id);
        if (! $cat) {
            return $this->notFoundResponse();
        }
        $cat->update($request->validate(['category_name' => ['required', 'string', 'max:100', Rule::unique('expense_categories', 'category_name')->ignore($cat->id)->whereNull('deleted_at')], 'description' => 'nullable|string|max:255']));

        return $this->successResponse($cat, 'Category updated');
    }

    public function destroyCategory($id)
    {
        $cat = ExpenseCategory::withCount('expenses')->find($id);
        if (! $cat) {
            return $this->notFoundResponse();
        }
        if ($cat->expenses_count > 0) {
            return $this->errorResponse("{$cat->expenses_count} expense(s) use this category, so it cannot be deleted.", [], 422);
        }
        $cat->delete();

        return $this->noContentResponse('Category deleted');
    }
}

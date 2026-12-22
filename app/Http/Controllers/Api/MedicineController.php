<?php

namespace App\Http\Controllers\Api;

use App\Models\Medicine;
use App\Models\MedicineCategory;
use App\Models\MedicineUnit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Http\Request;

class MedicineController extends BaseController
{
    protected $model = Medicine::class;

    /** Active medicines for the prescribing picker, with current (non-expired) stock. */
    public function lookup(Request $request)
    {
        // Without `q` the whole active list is returned, for dropdowns.
        $request->validate(['q' => 'nullable|string|max:100']);
        $q = trim((string) $request->input('q'));
        $like = '%' . addcslashes($q, '%_\\') . '%';

        $medicines = Medicine::withAvailableStock()
            ->with('unit:id,unit_name,abbreviation')
            ->where('is_active', true)
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w->where('generic_name', 'like', $like)->orWhere('brand_name', 'like', $like)->orWhere('medicine_code', 'like', $like)))
            ->orderBy('generic_name')
            ->orderBy('strength')
            ->limit($q !== '' ? 15 : 2000)
            ->get(['id', 'unit_id', 'medicine_code', 'generic_name', 'brand_name', 'strength', 'dosage_form', 'default_sale_price', 'is_prescription_required']);

        return $this->successResponse($medicines);
    }

    /** Catalogue with current in-date stock. */
    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'category_id' => 'nullable|integer',
            'active' => 'nullable|in:0,1',
            'stock' => 'nullable|in:low,out,ok',
        ]);

        $query = Medicine::withAvailableStock()
            ->with(['category:id,category_name', 'unit:id,unit_name,abbreviation'])
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', $request->input('category_id')))
            ->when($request->filled('active'), fn ($q) => $q->where('is_active', $request->input('active') === '1'))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('generic_name', 'like', $like)->orWhere('brand_name', 'like', $like)
                    ->orWhere('medicine_code', 'like', $like)->orWhere('barcode', 'like', $like));
            })
            ->when($request->input('stock') === 'out', fn ($q) => $q->havingRaw('COALESCE(available_stock, 0) <= 0'))
            ->when($request->input('stock') === 'low', fn ($q) => $q->havingRaw('COALESCE(available_stock, 0) > 0 AND reorder_level > 0 AND COALESCE(available_stock, 0) <= reorder_level'))
            ->when($request->input('stock') === 'ok', fn ($q) => $q->havingRaw('COALESCE(available_stock, 0) > 0 AND (reorder_level = 0 OR COALESCE(available_stock, 0) > reorder_level)'))
            ->orderBy('generic_name');

        return $this->paginateResponse($query, $request);
    }

    public function show($id)
    {
        $medicine = Medicine::withAvailableStock()->with(['category:id,category_name', 'unit:id,unit_name,abbreviation', 'batches' => fn ($q) => $q->where('quantity_on_hand', '>', 0)->orderBy('expiry_date')])->find($id);

        return $medicine ? $this->successResponse($medicine) : $this->notFoundResponse('Medicine not found');
    }

    public function store(Request $request)
    {
        // The code is generated, not typed: MED-00001, MED-00002, ... from the row id.
        $medicine = DB::transaction(function () use ($request) {
            $medicine = Medicine::create($this->validated($request) + ['medicine_code' => 'tmp-' . Str::uuid()]);
            $medicine->update(['medicine_code' => 'MED-' . str_pad((string) $medicine->id, 5, '0', STR_PAD_LEFT)]);

            return $medicine;
        });
        $this->logActivity("Medicine {$medicine->generic_name} created", $medicine, [], 'created', 'medicines');

        return $this->createdResponse($medicine->load(['category:id,category_name', 'unit:id,unit_name,abbreviation']));
    }

    public function update(Request $request, $id)
    {
        $medicine = Medicine::find($id);
        if (!$medicine) {
            return $this->notFoundResponse('Medicine not found');
        }
        $medicine->update($this->validated($request, $medicine));
        $this->logActivity("Medicine {$medicine->generic_name} updated", $medicine, [], 'updated', 'medicines');

        return $this->successResponse($medicine->load(['category:id,category_name', 'unit:id,unit_name,abbreviation']), 'Medicine updated');
    }

    public function destroy($id)
    {
        $medicine = Medicine::find($id);
        if (!$medicine) {
            return $this->notFoundResponse('Medicine not found');
        }
        if ($medicine->batches()->where('quantity_on_hand', '>', 0)->exists()) {
            return $this->validationErrorResponse(['medicine' => ['This medicine still has stock. Remove the stock first, or mark it inactive.']], 'Cannot delete a medicine with stock');
        }
        if (\App\Models\PrescriptionItem::where('medicine_id', $medicine->id)->exists()) {
            return $this->validationErrorResponse(['medicine' => ['This medicine has been prescribed, so it is kept for the records. Mark it inactive instead.']], 'Cannot delete a prescribed medicine');
        }
        $medicine->delete();
        $this->logActivity("Medicine {$medicine->generic_name} deleted", $medicine, [], 'deleted', 'medicines');

        return $this->noContentResponse('Medicine deleted');
    }

    private function validated(Request $request, ?Medicine $medicine = null): array
    {
        return $request->validate([
            // Same generic name + strength + form + brand = the same medicine.
            'generic_name' => ['required', 'string', 'max:160', Rule::unique('medicines', 'generic_name')
                ->where('strength', $request->input('strength'))
                ->where('dosage_form', $request->input('dosage_form'))
                ->where('brand_name', $request->input('brand_name'))
                ->whereNull('deleted_at')
                ->ignore($medicine?->id)],
            'brand_name' => 'nullable|string|max:160',
            'strength' => 'nullable|string|max:80',
            'dosage_form' => ['nullable', Rule::enum(\App\Enums\DosageForm::class)],
            'barcode' => ['nullable', 'string', 'max:80', Rule::unique('medicines', 'barcode')->ignore($medicine?->id)],
            'category_id' => 'nullable|integer|exists:medicine_categories,id',
            'unit_id' => 'required|integer|exists:medicine_units,id',
            'reorder_level' => 'required|numeric|min:0|max:9999999',
            'default_sale_price' => 'required|numeric|min:0|max:9999999',
            'is_prescription_required' => 'boolean',
            'is_active' => 'boolean',
        ], [
            'generic_name.unique' => 'This medicine already exists with the same strength, form and brand.',
        ]);
    }

    public function categories()
    {
        return $this->successResponse(MedicineCategory::orderBy('category_name')->get(['id', 'category_name']));
    }

    public function storeCategory(Request $request)
    {
        $data = $request->validate(['category_name' => 'required|string|max:100|unique:medicine_categories,category_name']);

        return $this->createdResponse(MedicineCategory::create($data));
    }

    public function updateCategory(Request $request, $id)
    {
        $c = MedicineCategory::find($id);
        if (!$c) {
            return $this->notFoundResponse('Category not found');
        }
        $c->update($request->validate(['category_name' => ['required', 'string', 'max:100', Rule::unique('medicine_categories', 'category_name')->ignore($c->id)]]));

        return $this->successResponse($c, 'Category updated');
    }

    public function destroyCategory($id)
    {
        $c = MedicineCategory::find($id);
        if (!$c) {
            return $this->notFoundResponse('Category not found');
        }
        if (Medicine::where('category_id', $c->id)->exists()) {
            return $this->validationErrorResponse(['category' => ['Medicines use this category. Move them to another category first.']], 'Category in use');
        }
        $c->delete();

        return $this->noContentResponse('Category deleted');
    }

    public function updateUnit(Request $request, $id)
    {
        $u = MedicineUnit::find($id);
        if (!$u) {
            return $this->notFoundResponse('Unit not found');
        }
        $u->update($request->validate([
            'unit_name' => ['required', 'string', 'max:60', Rule::unique('medicine_units', 'unit_name')->ignore($u->id)],
            'abbreviation' => ['required', 'string', 'max:15', Rule::unique('medicine_units', 'abbreviation')->ignore($u->id)],
        ]));

        return $this->successResponse($u, 'Unit updated');
    }

    public function destroyUnit($id)
    {
        $u = MedicineUnit::find($id);
        if (!$u) {
            return $this->notFoundResponse('Unit not found');
        }
        if (Medicine::withTrashed()->where('unit_id', $u->id)->exists()) {
            return $this->validationErrorResponse(['unit' => ['Medicines use this unit. Change their unit first.']], 'Unit in use');
        }
        $u->delete();

        return $this->noContentResponse('Unit deleted');
    }

    public function units()
    {
        return $this->successResponse(MedicineUnit::orderBy('unit_name')->get(['id', 'unit_name', 'abbreviation']));
    }

    public function storeUnit(Request $request)
    {
        $data = $request->validate(['unit_name' => 'required|string|max:60|unique:medicine_units,unit_name', 'abbreviation' => 'required|string|max:15|unique:medicine_units,abbreviation']);

        return $this->createdResponse(MedicineUnit::create($data));
    }
}

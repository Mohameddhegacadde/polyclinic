<?php

namespace App\Http\Controllers\Api;

use App\Models\Supplier;
use Illuminate\Http\Request;

class SupplierController extends BaseController
{
    protected $model = Supplier::class;

    public function index(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100', 'active' => 'nullable|in:0,1']);

        $query = Supplier::withCount('purchases')
            ->when($request->filled('active'), fn ($q) => $q->where('is_active', $request->input('active') === '1'))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('supplier_name', 'like', $like)->orWhere('contact_person', 'like', $like)->orWhere('phone', 'like', $like));
            })
            ->orderBy('supplier_name');

        return $this->paginateResponse($query, $request);
    }

    /** Active suppliers for pickers. */
    public function options()
    {
        return $this->successResponse(Supplier::where('is_active', true)->orderBy('supplier_name')->get(['id', 'supplier_name']));
    }

    public function store(Request $request)
    {
        $supplier = Supplier::create($this->rules($request));
        $this->logActivity("Supplier {$supplier->supplier_name} created", $supplier, [], 'created', 'suppliers');

        return $this->createdResponse($supplier);
    }

    public function update(Request $request, $id)
    {
        $supplier = Supplier::find($id);
        if (!$supplier) {
            return $this->notFoundResponse('Supplier not found');
        }
        $supplier->update($this->rules($request));
        $this->logActivity("Supplier {$supplier->supplier_name} updated", $supplier, [], 'updated', 'suppliers');

        return $this->successResponse($supplier, 'Supplier updated');
    }

    public function destroy($id)
    {
        $supplier = Supplier::withCount('purchases')->find($id);
        if (!$supplier) {
            return $this->notFoundResponse('Supplier not found');
        }
        if ($supplier->purchases_count > 0) {
            return $this->validationErrorResponse(['supplier' => ['This supplier has purchase records. Mark it inactive instead.']], 'Cannot delete a supplier with purchases');
        }
        $supplier->delete();
        $this->logActivity("Supplier {$supplier->supplier_name} deleted", $supplier, [], 'deleted', 'suppliers');

        return $this->noContentResponse('Supplier deleted');
    }

    private function rules(Request $request): array
    {
        return $request->validate([
            'supplier_name' => 'required|string|max:160',
            'contact_person' => 'nullable|string|max:120',
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+()\\-\\s]{6,30}$/'],
            'email' => 'nullable|email|max:150',
            'address' => 'nullable|string|max:255',
            'is_active' => 'boolean',
        ], ['phone.regex' => 'Enter a valid phone number.']);
    }
}

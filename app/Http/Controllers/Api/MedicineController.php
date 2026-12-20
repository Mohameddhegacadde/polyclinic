<?php

namespace App\Http\Controllers\Api;

use App\Models\Medicine;
use Illuminate\Http\Request;

class MedicineController extends BaseController
{
    protected $model = Medicine::class;

    /** Active medicines for the prescribing picker, with current (non-expired) stock. */
    public function lookup(Request $request)
    {
        $request->validate(['q' => 'required|string|min:1|max:100']);
        $like = '%' . addcslashes(trim($request->input('q')), '%_\\') . '%';

        $medicines = Medicine::withAvailableStock()
            ->with('unit:id,unit_name,abbreviation')
            ->where('is_active', true)
            ->where(fn ($w) => $w->where('generic_name', 'like', $like)->orWhere('brand_name', 'like', $like)->orWhere('medicine_code', 'like', $like))
            ->orderBy('generic_name')
            ->limit(15)
            ->get(['id', 'unit_id', 'medicine_code', 'generic_name', 'brand_name', 'strength', 'dosage_form']);

        return $this->successResponse($medicines);
    }
}

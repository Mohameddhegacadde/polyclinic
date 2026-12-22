<?php

namespace App\Http\Controllers\Api;

use App\Models\Diagnosis;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DiagnosisController extends BaseController
{
    protected $model = Diagnosis::class;

    /** Search by code or name, e.g. "J06" or "malaria". */
    public function lookup(Request $request)
    {
        // Without `q` the whole list is returned, for dropdowns.
        $request->validate(['q' => 'nullable|string|max:100']);
        $q = trim((string) $request->input('q'));
        if ($q === '') {
            return $this->successResponse(Diagnosis::orderBy('diagnosis_name')->limit(5000)->get(['id', 'diagnosis_code', 'diagnosis_name']));
        }
        $like = '%' . addcslashes($q, '%_\\') . '%';

        $diagnoses = Diagnosis::where(fn ($w) => $w->where('diagnosis_code', 'like', addcslashes($q, '%_\\') . '%')->orWhere('diagnosis_name', 'like', $like))
            ->orderByRaw('diagnosis_code LIKE ? DESC', [addcslashes($q, '%_\\') . '%'])
            ->orderBy('diagnosis_name')
            ->limit(15)
            ->get(['id', 'diagnosis_code', 'diagnosis_name']);

        return $this->successResponse($diagnoses);
    }

    /** Doctors can add a diagnosis that is missing from the list. */
    public function store(Request $request)
    {
        $data = $request->validate([
            'diagnosis_code' => ['nullable', 'string', 'max:30', Rule::unique('diagnoses', 'diagnosis_code')->whereNull('deleted_at')],
            'diagnosis_name' => ['required', 'string', 'max:180', Rule::unique('diagnoses', 'diagnosis_name')->whereNull('deleted_at')],
        ], [
            'diagnosis_code.unique' => 'A diagnosis with this code already exists.',
            'diagnosis_name.unique' => 'This diagnosis is already in the list. Pick it from the dropdown.',
        ]);

        $diagnosis = Diagnosis::create($data);
        $this->logActivity("Diagnosis added to the list: {$diagnosis->diagnosis_name}", $diagnosis, ['attributes' => $data], 'created', 'consultations');

        return $this->createdResponse($diagnosis->only(['id', 'diagnosis_code', 'diagnosis_name']), 'Diagnosis added');
    }
}

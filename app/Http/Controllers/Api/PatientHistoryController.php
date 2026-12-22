<?php

namespace App\Http\Controllers\Api;

use App\Models\Patient;
use App\Models\PatientAllergy;
use App\Models\PatientCondition;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Allergies and conditions recorded on the patient (shared by reception and doctors).
 * Allergies are visible to anyone who can see the patient: they are a safety warning.
 */
class PatientHistoryController extends BaseController
{
    protected $model = PatientAllergy::class;

    public function summary(int $patientId)
    {
        $patient = Patient::find($patientId);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }

        return $this->successResponse([
            'allergies' => $patient->allergies()->with(['recordedBy:id,name', 'medicine:id,generic_name,brand_name,strength'])
                ->orderByDesc('is_active')
                ->orderByRaw("FIELD(severity, 'life_threatening', 'severe', 'moderate', 'mild')")
                ->get(),
            'conditions' => $patient->conditions()->with(['recordedBy:id,name', 'diagnosis:id,diagnosis_code,diagnosis_name'])
                ->orderByRaw("status = 'active' DESC")
                ->orderByDesc('onset_date')
                ->get(),
        ]);
    }

    public function storeAllergy(Request $request, int $patientId)
    {
        $patient = Patient::find($patientId);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }
        $data = $request->validate($this->allergyRules());

        $duplicate = $patient->allergies()->where('is_active', true)->where('allergen', $data['allergen'])->exists();
        if ($duplicate) {
            return $this->validationErrorResponse(['allergen' => ['This allergy is already recorded.']]);
        }

        $allergy = $patient->allergies()->create($data + ['recorded_by' => $request->user()->id, 'is_active' => true]);
        $this->logActivity("Allergy recorded for {$patient->patient_number}: {$allergy->allergen}", $patient, ['attributes' => $data], 'allergy_added', 'patients');

        return $this->createdResponse($allergy->load('recordedBy:id,name'), 'Allergy recorded');
    }

    public function updateAllergy(Request $request, int $patientId, int $id)
    {
        $allergy = PatientAllergy::where('patient_id', $patientId)->find($id);
        if (!$allergy) {
            return $this->notFoundResponse('Allergy not found');
        }
        $data = $request->validate($this->allergyRules() + ['is_active' => 'sometimes|boolean']);

        $old = $allergy->only(array_keys($data));
        $allergy->update($data);
        $this->logActivity("Allergy updated: {$allergy->allergen}", $allergy->patient, ['old' => $old, 'attributes' => $data], 'allergy_updated', 'patients');

        return $this->successResponse($allergy->load('recordedBy:id,name'), 'Allergy updated');
    }

    public function storeCondition(Request $request, int $patientId)
    {
        $patient = Patient::find($patientId);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }
        $data = $request->validate($this->conditionRules());

        if ($patient->conditions()->where('condition_name', $data['condition_name'])->where('condition_type', $data['condition_type'])->exists()) {
            return $this->validationErrorResponse(['condition_name' => ['This condition is already recorded for the patient. Edit the existing entry instead.']]);
        }

        $condition = $patient->conditions()->create($data + ['recorded_by' => $request->user()->id]);
        $this->logActivity("Condition recorded for {$patient->patient_number}: {$condition->condition_name}", $patient, ['attributes' => $data], 'condition_added', 'patients');

        return $this->createdResponse($condition->load('recordedBy:id,name'), 'Condition recorded');
    }

    public function updateCondition(Request $request, int $patientId, int $id)
    {
        $condition = PatientCondition::where('patient_id', $patientId)->find($id);
        if (!$condition) {
            return $this->notFoundResponse('Condition not found');
        }
        $data = $request->validate($this->conditionRules());

        $old = $condition->only(array_keys($data));
        $condition->update($data);
        $this->logActivity("Condition updated: {$condition->condition_name}", $condition->patient, ['old' => $old, 'attributes' => $data], 'condition_updated', 'patients');

        return $this->successResponse($condition->load('recordedBy:id,name'), 'Condition updated');
    }

    private function allergyRules(): array
    {
        return [
            'allergy_type' => ['required', Rule::in(PatientAllergy::TYPES)],
            'allergen' => 'required|string|max:150',
            'medicine_id' => 'nullable|integer|exists:medicines,id',
            'reaction' => 'nullable|string|max:255',
            'severity' => ['required', Rule::in(PatientAllergy::SEVERITIES)],
            'noted_on' => 'nullable|date|before_or_equal:today',
        ];
    }

    private function conditionRules(): array
    {
        return [
            'condition_type' => ['required', Rule::in(PatientCondition::TYPES)],
            'condition_name' => 'required|string|max:180',
            'diagnosis_id' => 'nullable|integer|exists:diagnoses,id',
            'onset_date' => 'nullable|date|before_or_equal:today',
            'status' => ['required', Rule::in(PatientCondition::STATUSES)],
            'notes' => 'nullable|string|max:255',
        ];
    }
}

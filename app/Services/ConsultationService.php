<?php

namespace App\Services;

use App\Enums\AssignmentStatus;
use App\Enums\ConsultationStatus;
use App\Enums\PrescriptionStatus;
use App\Enums\VisitStatus;
use App\Models\Consultation;
use App\Models\Diagnosis;
use App\Models\Doctor;
use App\Models\Medicine;
use App\Models\PatientAllergy;
use App\Models\PatientVisit;
use App\Models\Prescription;
use App\Models\PrescriptionItem;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Doctor workflow: start a consultation for an assigned visit, write notes,
 * diagnoses and a prescription, then complete it (which locks it, sends the
 * prescription to the pharmacy and moves the visit on).
 */
class ConsultationService
{
    /** Starts (or resumes) the consultation for a visit assigned to this doctor. */
    public function start(PatientVisit $visit, Doctor $doctor): Consultation
    {
        return DB::transaction(function () use ($visit, $doctor) {
            $visit = PatientVisit::whereKey($visit->id)->lockForUpdate()->firstOrFail();

            $existing = Consultation::where('visit_id', $visit->id)->first();
            if ($existing) {
                if ($existing->doctor_id !== $doctor->id) {
                    throw ValidationException::withMessages(['visit' => 'Another doctor is already seeing this patient.']);
                }

                return $existing;
            }

            $assignment = $visit->assignments()->where('status', AssignmentStatus::ASSIGNED)->latest('id')->first();
            if (!$assignment || $assignment->doctor_id !== $doctor->id) {
                throw ValidationException::withMessages(['visit' => 'This patient is not assigned to you.']);
            }
            if ($visit->status !== VisitStatus::ASSIGNED) {
                throw ValidationException::withMessages(['visit' => 'This visit is ' . str_replace('_', ' ', $visit->status->value) . '.']);
            }

            $assignment->update(['status' => AssignmentStatus::IN_PROGRESS]);
            $visit->update(['status' => VisitStatus::IN_CONSULTATION]);

            return Consultation::create([
                'visit_id' => $visit->id,
                'doctor_id' => $doctor->id,
                'consultation_at' => now(),
                'status' => ConsultationStatus::DRAFT,
            ]);
        });
    }

    public function updateNotes(Consultation $consultation, array $data): Consultation
    {
        $this->ensureDraft($consultation);
        $consultation->update($data);

        return $consultation;
    }

    public function addDiagnosis(Consultation $consultation, Diagnosis $diagnosis, bool $isPrimary, ?string $notes): void
    {
        DB::transaction(function () use ($consultation, $diagnosis, $isPrimary, $notes) {
            $this->ensureDraft($consultation, lock: true);

            if ($consultation->diagnoses()->whereKey($diagnosis->id)->exists()) {
                throw ValidationException::withMessages(['diagnosis_id' => 'This diagnosis is already recorded.']);
            }

            // The first diagnosis is primary unless the doctor says otherwise later.
            $isPrimary = $isPrimary || !$consultation->diagnoses()->exists();
            if ($isPrimary) {
                $consultation->diagnoses()->newPivotQuery()->update(['is_primary' => false]);
            }

            $consultation->diagnoses()->attach($diagnosis->id, ['is_primary' => $isPrimary, 'notes' => $notes]);
        });
    }

    public function setPrimaryDiagnosis(Consultation $consultation, int $diagnosisId): void
    {
        DB::transaction(function () use ($consultation, $diagnosisId) {
            $this->ensureDraft($consultation, lock: true);
            if (!$consultation->diagnoses()->whereKey($diagnosisId)->exists()) {
                throw ValidationException::withMessages(['diagnosis_id' => 'Diagnosis not found on this consultation.']);
            }
            $consultation->diagnoses()->newPivotQuery()->update(['is_primary' => false]);
            $consultation->diagnoses()->updateExistingPivot($diagnosisId, ['is_primary' => true]);
        });
    }

    public function removeDiagnosis(Consultation $consultation, int $diagnosisId): void
    {
        DB::transaction(function () use ($consultation, $diagnosisId) {
            $this->ensureDraft($consultation, lock: true);
            $wasPrimary = (bool) $consultation->diagnoses()->whereKey($diagnosisId)->first()?->pivot->is_primary;
            $consultation->diagnoses()->detach($diagnosisId);

            // Keep exactly one primary while any diagnosis remains.
            if ($wasPrimary) {
                $next = $consultation->diagnoses()->orderBy('consultation_diagnoses.created_at')->first();
                if ($next) {
                    $consultation->diagnoses()->updateExistingPivot($next->id, ['is_primary' => true]);
                }
            }
        });
    }

    /**
     * Adds a medicine to the consultation's draft prescription (created on first use).
     * A match with an active drug allergy is refused unless the doctor acknowledges it.
     */
    public function addPrescriptionItem(Consultation $consultation, array $data, bool $acknowledgeAllergy): PrescriptionItem
    {
        return DB::transaction(function () use ($consultation, $data, $acknowledgeAllergy) {
            $this->ensureDraft($consultation, lock: true);

            $medicine = Medicine::find($data['medicine_id']);
            if (!$medicine || !$medicine->is_active) {
                throw ValidationException::withMessages(['medicine_id' => 'This medicine is not available for prescribing.']);
            }

            $conflicts = $this->allergyConflicts($consultation->visit->patient_id, $medicine);
            if ($conflicts->isNotEmpty() && !$acknowledgeAllergy) {
                throw ValidationException::withMessages([
                    'medicine_id' => 'Allergy warning: the patient is allergic to ' . $conflicts->pluck('allergen')->implode(', ')
                        . '. Confirm to prescribe anyway.',
                ]);
            }

            $prescription = $this->draftPrescription($consultation);
            if ($prescription->items()->where('medicine_id', $medicine->id)->exists()) {
                throw ValidationException::withMessages(['medicine_id' => 'This medicine is already on the prescription. Edit the existing line instead.']);
            }

            return $prescription->items()->create(collect($data)->only([
                'medicine_id', 'dose', 'route', 'frequency', 'duration', 'quantity_prescribed', 'instructions',
            ])->all());
        });
    }

    public function updatePrescriptionItem(Consultation $consultation, PrescriptionItem $item, array $data): PrescriptionItem
    {
        $this->ensureDraft($consultation);
        $this->ensureItemBelongs($consultation, $item);
        $item->update(collect($data)->only(['dose', 'route', 'frequency', 'duration', 'quantity_prescribed', 'instructions'])->all());

        return $item;
    }

    public function removePrescriptionItem(Consultation $consultation, PrescriptionItem $item): void
    {
        DB::transaction(function () use ($consultation, $item) {
            $this->ensureDraft($consultation, lock: true);
            $this->ensureItemBelongs($consultation, $item);

            $prescription = $item->prescription;
            $item->delete();

            // An empty draft prescription is removed so no empty order reaches the pharmacy.
            if (!$prescription->items()->exists()) {
                $prescription->delete();
            }
        });
    }

    /** Locks the consultation, submits the prescription and moves the visit forward. */
    public function complete(Consultation $consultation): Consultation
    {
        return DB::transaction(function () use ($consultation) {
            $consultation = $this->ensureDraft($consultation, lock: true);

            if (!$consultation->diagnoses()->exists()) {
                throw ValidationException::withMessages(['diagnoses' => 'Add at least one diagnosis before completing the consultation.']);
            }

            $consultation->update(['status' => ConsultationStatus::SIGNED, 'signed_at' => now()]);

            $prescription = $consultation->prescriptions()->where('status', PrescriptionStatus::DRAFT)->first();
            $sentToPharmacy = false;
            if ($prescription && $prescription->items()->exists()) {
                $prescription->update(['status' => PrescriptionStatus::PENDING, 'submitted_at' => now()]);
                $sentToPharmacy = true;
            }

            $visit = PatientVisit::whereKey($consultation->visit_id)->lockForUpdate()->first();
            $visit->assignments()->where('doctor_id', $consultation->doctor_id)
                ->where('status', AssignmentStatus::IN_PROGRESS)
                ->update(['status' => AssignmentStatus::COMPLETED]);
            $visit->update(['status' => $sentToPharmacy ? VisitStatus::AWAITING_PHARMACY : VisitStatus::COMPLETED]);

            return $consultation;
        });
    }

    /** The prescribing doctor withdraws a prescription the pharmacy has not started. */
    public function cancelPrescription(Prescription $prescription, string $reason, User $by): Prescription
    {
        return DB::transaction(function () use ($prescription, $reason, $by) {
            $prescription = Prescription::whereKey($prescription->id)->lockForUpdate()->firstOrFail();
            if ($prescription->status !== PrescriptionStatus::PENDING) {
                throw ValidationException::withMessages([
                    'reason' => 'Only prescriptions waiting at the pharmacy can be cancelled (this one is ' . str_replace('_', ' ', $prescription->status->value) . ').',
                ]);
            }

            $prescription->update([
                'status' => PrescriptionStatus::CANCELLED,
                'cancelled_at' => now(),
                'cancelled_by' => $by->id,
                'cancel_reason' => $reason,
            ]);

            // Nothing left for the pharmacy on this visit: the visit is done.
            $visit = $prescription->consultation->visit;
            $stillOpen = Prescription::whereHas('consultation', fn ($q) => $q->where('visit_id', $visit->id))
                ->whereIn('status', PrescriptionStatus::open())
                ->exists();
            if (!$stillOpen && $visit->status === VisitStatus::AWAITING_PHARMACY) {
                $visit->update(['status' => VisitStatus::COMPLETED]);
            }

            return $prescription;
        });
    }

    /**
     * Active drug allergies that match a medicine: an allergy linked to this medicine,
     * or an allergen name contained in the generic/brand name (or the reverse).
     * It does not know drug classes (e.g. penicillin → amoxicillin) unless the
     * allergy is recorded against the specific medicine.
     */
    public function allergyConflicts(int $patientId, Medicine $medicine): Collection
    {
        $names = array_filter([mb_strtolower($medicine->generic_name), mb_strtolower((string) $medicine->brand_name)]);

        return PatientAllergy::where('patient_id', $patientId)
            ->where('is_active', true)
            ->where('allergy_type', 'drug')
            ->get()
            ->filter(function (PatientAllergy $a) use ($medicine, $names) {
                if ($a->medicine_id === $medicine->id) {
                    return true;
                }
                $allergen = mb_strtolower(trim($a->allergen));
                foreach ($names as $name) {
                    if ($allergen !== '' && (str_contains($name, $allergen) || str_contains($allergen, $name))) {
                        return true;
                    }
                }

                return false;
            })
            ->values();
    }

    private function draftPrescription(Consultation $consultation): Prescription
    {
        return $consultation->prescriptions()->where('status', PrescriptionStatus::DRAFT)->first()
            ?? $consultation->prescriptions()->create([
                'prescription_number' => NumberSequence::next('RX', now()->format('Ymd')),
                'prescribed_at' => now(),
                'status' => PrescriptionStatus::DRAFT,
            ]);
    }

    private function ensureDraft(Consultation $consultation, bool $lock = false): Consultation
    {
        if ($lock) {
            $consultation = Consultation::whereKey($consultation->id)->lockForUpdate()->firstOrFail();
        }
        if (!$consultation->isDraft()) {
            throw ValidationException::withMessages(['consultation' => 'This consultation is completed and can no longer be changed.']);
        }

        return $consultation;
    }

    private function ensureItemBelongs(Consultation $consultation, PrescriptionItem $item): void
    {
        $prescription = $item->prescription;
        if (!$prescription || $prescription->consultation_id !== $consultation->id || $prescription->status !== PrescriptionStatus::DRAFT) {
            throw ValidationException::withMessages(['item' => 'This prescription line cannot be changed.']);
        }
    }
}

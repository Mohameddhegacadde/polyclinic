<?php

namespace App\Services;

use App\Enums\AssignmentStatus;
use App\Enums\VisitStatus;
use App\Enums\VisitType;
use App\Models\Appointment;
use App\Models\Doctor;
use App\Models\DoctorAssignment;
use App\Models\Patient;
use App\Models\PatientVisit;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Reception workflow rules: checking a patient in and assigning a doctor.
 * Every method runs in one transaction; callers may wrap it in a larger one.
 */
class VisitService
{
    /**
     * Opens a visit for a patient (walk-in, follow-up, emergency, or from an appointment).
     *
     * @param array{visit_type: string, chief_complaint?: ?string, notes?: ?string, doctor_id?: ?int} $data
     */
    public function checkIn(Patient $patient, array $data, User $by, ?Appointment $appointment = null): PatientVisit
    {
        return DB::transaction(function () use ($patient, $data, $by, $appointment) {
            // Lock the patient so two receptionists cannot check the same person in twice.
            $patient = Patient::whereKey($patient->id)->lockForUpdate()->firstOrFail();

            if (!$patient->is_active) {
                throw ValidationException::withMessages(['patient_id' => 'This patient record is inactive. Reactivate it before checking in.']);
            }

            $open = PatientVisit::where('patient_id', $patient->id)
                ->whereIn('status', VisitStatus::inQueue())
                ->first();
            if ($open) {
                throw ValidationException::withMessages([
                    'patient_id' => "{$patient->full_name} is already in the queue (visit {$open->visit_number}).",
                ]);
            }

            $doctor = !empty($data['doctor_id']) ? $this->bookableDoctor((int) $data['doctor_id']) : null;

            $visit = PatientVisit::create([
                'patient_id' => $patient->id,
                'appointment_id' => $appointment?->id,
                'visit_number' => NumberSequence::next('VS', now()->format('Ymd')),
                'visit_type' => $appointment ? VisitType::APPOINTMENT : $data['visit_type'],
                'visit_at' => now(),
                'chief_complaint' => $data['chief_complaint'] ?? null,
                'notes' => $data['notes'] ?? null,
                'status' => VisitStatus::WAITING,
                'created_by' => $by->id,
            ]);

            if ($doctor) {
                $this->createAssignment($visit, $doctor, $by);
            }

            return $visit;
        });
    }

    /** Assigns (or re-assigns) a doctor while the patient is still waiting. */
    public function assignDoctor(PatientVisit $visit, int $doctorId, User $by, ?string $notes = null): PatientVisit
    {
        return DB::transaction(function () use ($visit, $doctorId, $by, $notes) {
            $visit = PatientVisit::whereKey($visit->id)->lockForUpdate()->firstOrFail();

            if (!$visit->status->isEditableByReception()) {
                throw ValidationException::withMessages([
                    'doctor_id' => 'The doctor can only be changed while the patient is waiting (visit is ' . str_replace('_', ' ', $visit->status->value) . ').',
                ]);
            }

            $doctor = $this->bookableDoctor($doctorId);

            $current = $visit->assignments()->where('status', AssignmentStatus::ASSIGNED)->latest('id')->first();
            if ($current && $current->doctor_id === $doctor->id) {
                throw ValidationException::withMessages(['doctor_id' => 'This doctor is already assigned to the visit.']);
            }
            // Keep the previous assignment as history.
            $current?->update(['status' => AssignmentStatus::TRANSFERRED]);

            $this->createAssignment($visit, $doctor, $by, $notes);

            return $visit;
        });
    }

    private function createAssignment(PatientVisit $visit, Doctor $doctor, User $by, ?string $notes = null): void
    {
        DoctorAssignment::create([
            'visit_id' => $visit->id,
            'doctor_id' => $doctor->id,
            'assigned_by' => $by->id,
            'assigned_at' => now(),
            'status' => AssignmentStatus::ASSIGNED,
            'notes' => $notes,
        ]);

        $visit->update(['status' => VisitStatus::ASSIGNED]);
    }

    public function bookableDoctor(int $doctorId, string $field = 'doctor_id'): Doctor
    {
        $doctor = Doctor::with('user')->find($doctorId);
        if (!$doctor || !$doctor->isBookable()) {
            throw ValidationException::withMessages([$field => 'This doctor is not available.']);
        }

        return $doctor;
    }
}

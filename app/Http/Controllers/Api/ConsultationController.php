<?php

namespace App\Http\Controllers\Api;

use App\Enums\AssignmentStatus;
use App\Enums\ConsultationStatus;
use App\Enums\VisitStatus;
use App\Models\Consultation;
use App\Models\Diagnosis;
use App\Models\PatientVisit;
use App\Models\PrescriptionItem;
use App\Services\ConsultationService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ConsultationController extends BaseController
{
    protected $model = Consultation::class;

    private const ROUTES = ['oral', 'iv', 'im', 'sc', 'topical', 'inhaled', 'rectal', 'sublingual', 'ophthalmic', 'otic', 'nasal', 'other'];

    public function __construct(private ConsultationService $consultations)
    {
    }

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
            'status' => ['nullable', Rule::enum(ConsultationStatus::class)],
            'doctor_id' => 'nullable|integer',
            'patient_id' => 'nullable|integer',
            'mine' => 'nullable|boolean',
        ]);

        $doctorId = $request->boolean('mine') ? ($request->user()->doctor?->id ?? 0) : $request->integer('doctor_id');

        $query = Consultation::with([
            'visit:id,patient_id,visit_number,visit_type,chief_complaint',
            'visit.patient:id,patient_number,full_name,sex,date_of_birth',
            'doctor:id,user_id', 'doctor.user:id,name',
            'diagnoses' => fn ($q) => $q->select('diagnoses.id', 'diagnosis_code', 'diagnosis_name'),
        ])
            ->withCount(['prescriptions as prescription_items_count' => fn ($q) => $q->join('prescription_items', 'prescription_items.prescription_id', '=', 'prescriptions.id')])
            ->when($doctorId, fn ($q) => $q->where('doctor_id', $doctorId))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('consultation_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('consultation_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('patient_id'), fn ($q) => $q->whereHas('visit', fn ($v) => $v->where('patient_id', $request->integer('patient_id'))))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->whereHas('visit', fn ($v) => $v->where('visit_number', 'like', $like)
                    ->orWhereHas('patient', fn ($p) => $p->where('full_name', 'like', $like)->orWhere('patient_number', 'like', $like)));
            })
            ->orderByDesc('consultation_at')
            ->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    /** The signed-in doctor's patients: assigned and waiting, or currently being seen. */
    public function myQueue(Request $request)
    {
        $doctor = $request->user()->doctor;
        if (!$doctor) {
            return $this->forbiddenResponse('Your account has no doctor profile. Ask an administrator to create one.');
        }

        $visits = PatientVisit::with([
            'patient:id,patient_number,full_name,sex,date_of_birth,phone',
            'latestVitals',
            'consultation:id,visit_id,status',
        ])
            ->withCount(['patient as active_allergies_count' => fn ($q) => $q->join('patient_allergies', 'patient_allergies.patient_id', '=', 'patients.id')->where('patient_allergies.is_active', true)])
            ->whereIn('status', [VisitStatus::ASSIGNED, VisitStatus::IN_CONSULTATION])
            ->whereHas('currentAssignment', fn ($a) => $a->where('doctor_id', $doctor->id)->whereIn('status', [AssignmentStatus::ASSIGNED, AssignmentStatus::IN_PROGRESS]))
            ->orderByRaw("status = 'in_consultation' DESC")
            ->orderByRaw("visit_type = 'emergency' DESC")
            ->orderBy('visit_at')
            ->get();

        return $this->successResponse([
            'doctor' => ['id' => $doctor->id, 'name' => $request->user()->name],
            'visits' => $visits,
            'completed_today' => Consultation::where('doctor_id', $doctor->id)->where('status', ConsultationStatus::SIGNED)->whereDate('signed_at', today())->count(),
        ]);
    }

    public function start(Request $request, int $visitId)
    {
        $doctor = $request->user()->doctor;
        if (!$doctor) {
            return $this->forbiddenResponse('Your account has no doctor profile.');
        }
        $visit = PatientVisit::find($visitId);
        if (!$visit) {
            return $this->notFoundResponse('Visit not found');
        }

        $isNew = !$visit->consultation()->exists();
        $consultation = $this->consultations->start($visit, $doctor);
        if ($isNew) {
            $this->logActivity("Consultation started for visit {$visit->visit_number}", $consultation, [], 'created', 'consultations');
        }

        return $this->successResponse(['id' => $consultation->id], $isNew ? 'Consultation started' : 'Consultation resumed');
    }

    public function details(Request $request, int $id)
    {
        $consultation = Consultation::find($id);
        if (!$consultation) {
            return $this->notFoundResponse('Consultation not found');
        }

        return $this->successResponse($this->detail($consultation, $request));
    }

    public function update(Request $request, $id)
    {
        $consultation = $this->ownConsultation($request, $id);
        $data = $request->validate([
            'history_of_present_illness' => 'nullable|string|max:5000',
            'examination_notes' => 'nullable|string|max:5000',
            'assessment' => 'nullable|string|max:5000',
            'treatment_plan' => 'nullable|string|max:5000',
            'follow_up_date' => 'nullable|date|after:today',
        ]);

        $this->consultations->updateNotes($consultation, $data);

        return $this->successResponse($this->detail($consultation, $request), 'Notes saved');
    }

    public function addDiagnosis(Request $request, int $id)
    {
        $consultation = $this->ownConsultation($request, $id);
        $data = $request->validate([
            'diagnosis_id' => 'required|integer',
            'is_primary' => 'nullable|boolean',
            'notes' => 'nullable|string|max:255',
        ]);

        $diagnosis = Diagnosis::find($data['diagnosis_id']);
        if (!$diagnosis) {
            throw ValidationException::withMessages(['diagnosis_id' => 'Diagnosis not found.']);
        }

        $this->consultations->addDiagnosis($consultation, $diagnosis, (bool) ($data['is_primary'] ?? false), $data['notes'] ?? null);

        return $this->successResponse($this->detail($consultation, $request), 'Diagnosis added');
    }

    public function setPrimaryDiagnosis(Request $request, int $id, int $diagnosisId)
    {
        $consultation = $this->ownConsultation($request, $id);
        $this->consultations->setPrimaryDiagnosis($consultation, $diagnosisId);

        return $this->successResponse($this->detail($consultation, $request), 'Primary diagnosis updated');
    }

    public function removeDiagnosis(Request $request, int $id, int $diagnosisId)
    {
        $consultation = $this->ownConsultation($request, $id);
        $this->consultations->removeDiagnosis($consultation, $diagnosisId);

        return $this->successResponse($this->detail($consultation, $request), 'Diagnosis removed');
    }

    public function addItem(Request $request, int $id)
    {
        $consultation = $this->ownConsultation($request, $id);
        $data = $request->validate($this->itemRules() + [
            'medicine_id' => 'required|integer',
            'acknowledge_allergy' => 'nullable|boolean',
        ]);

        $item = $this->consultations->addPrescriptionItem($consultation, $data, $request->boolean('acknowledge_allergy'));
        if ($request->boolean('acknowledge_allergy')) {
            $this->logActivity(
                "Allergy warning overridden: {$item->medicine->generic_name} prescribed",
                $consultation,
                ['medicine_id' => $item->medicine_id, 'prescription_id' => $item->prescription_id],
                'allergy_override',
                'consultations'
            );
        }

        return $this->successResponse($this->detail($consultation, $request), 'Medicine added');
    }

    public function updateItem(Request $request, int $id, int $itemId)
    {
        $consultation = $this->ownConsultation($request, $id);
        $item = PrescriptionItem::find($itemId);
        if (!$item) {
            return $this->notFoundResponse('Prescription line not found');
        }
        $data = $request->validate($this->itemRules());

        $this->consultations->updatePrescriptionItem($consultation, $item, $data);

        return $this->successResponse($this->detail($consultation, $request), 'Prescription line updated');
    }

    public function removeItem(Request $request, int $id, int $itemId)
    {
        $consultation = $this->ownConsultation($request, $id);
        $item = PrescriptionItem::find($itemId);
        if (!$item) {
            return $this->notFoundResponse('Prescription line not found');
        }

        $this->consultations->removePrescriptionItem($consultation, $item);

        return $this->successResponse($this->detail($consultation, $request), 'Medicine removed');
    }

    public function complete(Request $request, int $id)
    {
        $consultation = $this->ownConsultation($request, $id);
        $consultation = $this->consultations->complete($consultation);
        $visit = $consultation->visit()->first();

        $this->logActivity(
            "Consultation completed for visit {$visit->visit_number}",
            $consultation,
            ['visit_status' => $visit->status->value],
            'completed',
            'consultations'
        );

        return $this->successResponse(
            $this->detail($consultation, $request),
            $visit->status === VisitStatus::AWAITING_PHARMACY ? 'Consultation completed. Prescription sent to the pharmacy.' : 'Consultation completed'
        );
    }

    /** Write actions are limited to the doctor who owns the consultation. */
    private function ownConsultation(Request $request, int|string $id): Consultation
    {
        $consultation = Consultation::find($id);
        if (!$consultation) {
            abort($this->notFoundResponse('Consultation not found'));
        }
        if ($consultation->doctor_id !== $request->user()->doctor?->id) {
            abort($this->forbiddenResponse('Only the doctor who started this consultation can change it.'));
        }

        return $consultation;
    }

    private function itemRules(): array
    {
        return [
            'dose' => 'required|string|max:100',
            'route' => ['required', Rule::in(self::ROUTES)],
            'frequency' => 'required|string|max:100',
            'duration' => 'required|string|max:100',
            'quantity_prescribed' => 'required|numeric|gt:0|max:100000',
            'instructions' => 'nullable|string|max:255',
        ];
    }

    private function detail(Consultation $consultation, Request $request): array
    {
        $consultation = $consultation->fresh([
            'doctor:id,user_id,specialization', 'doctor.user:id,name',
            'visit', 'visit.patient', 'visit.latestVitals',
            'visit.patient.allergies' => fn ($q) => $q->where('is_active', true)->orderByRaw("FIELD(severity, 'life_threatening', 'severe', 'moderate', 'mild')"),
            'visit.patient.conditions' => fn ($q) => $q->where('status', 'active')->orderBy('condition_name'),
            'diagnoses' => fn ($q) => $q->orderByDesc('consultation_diagnoses.is_primary')->orderBy('consultation_diagnoses.created_at'),
            'prescriptions' => fn ($q) => $q->latest('id'),
            'prescriptions.items.medicine' => fn ($q) => $q->withAvailableStock(),
            'prescriptions.items.medicine.unit:id,unit_name,abbreviation',
            'prescriptions.cancelledBy:id,name',
        ]);

        return [
            ...$consultation->toArray(),
            'is_own' => $consultation->doctor_id === $request->user()->doctor?->id,
            'can_edit' => $consultation->isDraft() && $consultation->doctor_id === $request->user()->doctor?->id,
            'previous_consultations' => Consultation::with(['diagnoses:id,diagnosis_code,diagnosis_name', 'doctor.user:id,name'])
                ->whereHas('visit', fn ($q) => $q->where('patient_id', $consultation->visit->patient_id))
                ->whereKeyNot($consultation->id)
                ->where('status', ConsultationStatus::SIGNED)
                ->latest('consultation_at')
                ->limit(5)
                ->get(['id', 'doctor_id', 'consultation_at', 'assessment']),
        ];
    }
}

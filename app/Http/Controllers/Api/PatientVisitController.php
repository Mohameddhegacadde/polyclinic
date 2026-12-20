<?php

namespace App\Http\Controllers\Api;

use App\Enums\AssignmentStatus;
use App\Enums\VisitStatus;
use App\Enums\VisitType;
use App\Models\Patient;
use App\Models\PatientVisit;
use App\Models\VitalSign;
use App\Services\VisitService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PatientVisitController extends BaseController
{
    protected $model = PatientVisit::class;

    private const LIST_RELATIONS = [
        'patient:id,patient_number,full_name,sex,date_of_birth,phone',
        'currentAssignment.doctor.user:id,name',
    ];

    public function __construct(private VisitService $visits)
    {
    }

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
            'status' => ['nullable', Rule::enum(VisitStatus::class)],
            'visit_type' => ['nullable', Rule::enum(VisitType::class)],
            'doctor_id' => 'nullable|integer',
            'patient_id' => 'nullable|integer',
        ]);

        $query = PatientVisit::with(self::LIST_RELATIONS)
            ->when($request->filled('date_from'), fn ($q) => $q->where('visit_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('visit_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('visit_type'), fn ($q) => $q->where('visit_type', $request->input('visit_type')))
            ->when($request->filled('patient_id'), fn ($q) => $q->where('patient_id', $request->integer('patient_id')))
            ->when($request->filled('doctor_id'), fn ($q) => $q->whereHas('currentAssignment', fn ($a) => $a->where('doctor_id', $request->integer('doctor_id'))))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('visit_number', 'like', $like)
                    ->orWhereHas('patient', fn ($p) => $p->where('patient_number', 'like', $like)
                        ->orWhere('phone', 'like', $like)
                        ->orWhere('full_name', 'like', $like)));
            })
            ->orderByDesc('visit_at')
            ->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    /** Patients currently in the clinic (any day), oldest first. */
    public function queue(Request $request)
    {
        $request->validate(['doctor_id' => 'nullable|integer']);

        $visits = PatientVisit::with([...self::LIST_RELATIONS, 'latestVitals'])
            ->whereIn('status', VisitStatus::inQueue())
            ->when($request->filled('doctor_id'), fn ($q) => $q->whereHas('currentAssignment', fn ($a) => $a->where('doctor_id', $request->integer('doctor_id'))))
            ->orderBy('visit_at')
            ->orderBy('id')
            ->get();

        $counts = $visits->countBy(fn (PatientVisit $v) => $v->status->value);

        return $this->successResponse([
            'visits' => $visits,
            'counts' => [
                'waiting' => $counts[VisitStatus::WAITING->value] ?? 0,
                'assigned' => $counts[VisitStatus::ASSIGNED->value] ?? 0,
                'in_consultation' => $counts[VisitStatus::IN_CONSULTATION->value] ?? 0,
            ],
        ]);
    }

    /** Check-in: opens a visit and optionally assigns a doctor straight away. */
    public function store(Request $request)
    {
        $data = $request->validate([
            'patient_id' => 'required|integer',
            'visit_type' => ['required', Rule::in(VisitType::manual())],
            'chief_complaint' => 'nullable|string|max:1000',
            'notes' => 'nullable|string|max:1000',
            'doctor_id' => 'nullable|integer',
        ]);

        if ($request->filled('doctor_id') && !$request->user()->can('assign doctors')) {
            return $this->forbiddenResponse('You do not have permission to assign doctors.');
        }

        $patient = Patient::find($data['patient_id']);
        if (!$patient) {
            throw ValidationException::withMessages(['patient_id' => 'Patient not found.']);
        }

        $visit = $this->visits->checkIn($patient, $data, $request->user());
        $this->logActivity("Patient {$patient->patient_number} checked in (visit {$visit->visit_number})", $visit, ['attributes' => $visit->getAttributes()], 'created', 'visits');

        return $this->createdResponse($this->loadDetail($visit), 'Patient checked in');
    }

    public function show($id)
    {
        $visit = PatientVisit::find($id);
        if (!$visit) {
            return $this->notFoundResponse('Visit not found');
        }

        return $this->successResponse($this->loadDetail($visit));
    }

    public function assignDoctor(Request $request, int $id)
    {
        $data = $request->validate(['doctor_id' => 'required|integer', 'notes' => 'nullable|string|max:255']);

        $visit = PatientVisit::find($id);
        if (!$visit) {
            return $this->notFoundResponse('Visit not found');
        }

        $previous = $visit->currentAssignment?->doctor_id;
        $this->visits->assignDoctor($visit, $data['doctor_id'], $request->user(), $data['notes'] ?? null);
        $visit = $this->loadDetail($visit);

        $this->logActivity(
            ($previous ? 'Doctor changed' : 'Doctor assigned') . " for visit {$visit->visit_number}: {$visit->currentAssignment->doctor->user->name}",
            $visit,
            ['old' => ['doctor_id' => $previous], 'attributes' => ['doctor_id' => $data['doctor_id']]],
            'updated',
            'visits'
        );

        return $this->successResponse($visit, 'Doctor assigned');
    }

    public function recordVitals(Request $request, int $id)
    {
        $data = $request->validate([
            'temperature_c' => 'nullable|numeric|between:30,45',
            'systolic_bp' => 'nullable|integer|between:50,300|required_with:diastolic_bp',
            'diastolic_bp' => 'nullable|integer|between:20,200|required_with:systolic_bp|lt:systolic_bp',
            'pulse_bpm' => 'nullable|integer|between:20,250',
            'respiratory_rate' => 'nullable|integer|between:4,80',
            'oxygen_saturation' => 'nullable|numeric|between:50,100',
            'weight_kg' => 'nullable|numeric|between:0.3,400',
            'height_cm' => 'nullable|numeric|between:20,250',
            'notes' => 'nullable|string|max:255',
        ]);

        $measurements = array_filter(array_diff_key($data, ['notes' => true]), fn ($v) => $v !== null && $v !== '');
        if (!$measurements) {
            throw ValidationException::withMessages(['temperature_c' => 'Enter at least one measurement.']);
        }

        $visit = PatientVisit::find($id);
        if (!$visit) {
            return $this->notFoundResponse('Visit not found');
        }
        if ($visit->status->isClosed()) {
            throw ValidationException::withMessages(['temperature_c' => 'This visit is closed.']);
        }

        $vitals = VitalSign::create($data + [
            'visit_id' => $visit->id,
            'recorded_by' => $request->user()->id,
            'measured_at' => now(),
        ]);

        $this->logActivity("Vital signs recorded for visit {$visit->visit_number}", $visit, ['attributes' => $measurements], 'updated', 'visits');

        return $this->createdResponse($vitals->load('recordedBy:id,name'), 'Vital signs recorded');
    }

    public function cancel(Request $request, int $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);

        $visit = DB::transaction(function () use ($id, $data, $request) {
            $visit = PatientVisit::whereKey($id)->lockForUpdate()->first();
            if (!$visit) {
                return null;
            }
            if (!$visit->status->isEditableByReception()) {
                throw ValidationException::withMessages([
                    'reason' => 'Only waiting visits can be cancelled (visit is ' . str_replace('_', ' ', $visit->status->value) . ').',
                ]);
            }

            $visit->assignments()->where('status', AssignmentStatus::ASSIGNED)->update(['status' => AssignmentStatus::CANCELLED]);
            $visit->update([
                'status' => VisitStatus::CANCELLED,
                'cancelled_at' => now(),
                'cancelled_by' => $request->user()->id,
                'cancellation_reason' => $data['reason'],
            ]);

            return $visit;
        });

        if (!$visit) {
            return $this->notFoundResponse('Visit not found');
        }

        $this->logActivity("Visit {$visit->visit_number} cancelled", $visit, ['reason' => $data['reason']], 'cancelled', 'visits');

        return $this->successResponse($this->loadDetail($visit), 'Visit cancelled');
    }

    private function loadDetail(PatientVisit $visit): PatientVisit
    {
        return $visit->fresh([
            'patient',
            'appointment:id,appointment_number,scheduled_at,ends_at,status',
            'currentAssignment.doctor.user:id,name',
            'assignments' => fn ($q) => $q->with(['doctor.user:id,name', 'assignedBy:id,name'])->orderBy('assigned_at')->orderBy('id'),
            'vitalSigns' => fn ($q) => $q->with('recordedBy:id,name')->orderByDesc('measured_at'),
            'createdBy:id,name',
            'cancelledBy:id,name',
        ]);
    }
}

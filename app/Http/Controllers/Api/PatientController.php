<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Enums\VisitStatus;
use App\Models\Patient;
use App\Services\NumberSequence;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PatientController extends BaseController
{
    protected $model = Patient::class;

    private const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    private const SORTABLE = ['patient_number', 'full_name', 'registered_at', 'date_of_birth'];
    private const SUMMARY_COLUMNS = ['id', 'patient_number', 'full_name', 'sex', 'date_of_birth', 'phone', 'is_active'];

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'status' => 'nullable|in:active,inactive',
            'sex' => 'nullable|in:male,female,other,unknown',
            'sort_by' => ['nullable', Rule::in(self::SORTABLE)],
            'sort_direction' => 'nullable|in:asc,desc',
        ]);

        $query = Patient::query()
            ->when($request->filled('q'), fn ($q) => $this->applyPatientSearch($q, $request->input('q')))
            ->when($request->input('status') === 'active', fn ($q) => $q->where('is_active', true))
            ->when($request->input('status') === 'inactive', fn ($q) => $q->where('is_active', false))
            ->when($request->filled('sex'), fn ($q) => $q->where('sex', $request->input('sex')))
            ->orderBy($request->input('sort_by', 'registered_at'), $request->input('sort_direction', 'desc'))
            ->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    /** Small list for pickers (check-in, booking): active patients only. */
    public function lookup(Request $request)
    {
        $request->validate(['q' => 'required|string|min:1|max:100']);

        $patients = $this->applyPatientSearch(Patient::query(), $request->input('q'))
            ->where('is_active', true)
            ->orderBy('full_name')
            ->limit(15)
            ->get(self::SUMMARY_COLUMNS);

        return $this->successResponse($patients);
    }

    public function store(Request $request)
    {
        $this->normalizeName($request);
        $data = $request->validate($this->rules() + ['confirm_duplicate' => 'nullable|boolean']);

        if (!$request->boolean('confirm_duplicate')) {
            $duplicates = $this->possibleDuplicates($data);
            if ($duplicates->isNotEmpty()) {
                return response()->json([
                    'success' => false,
                    'message' => 'A patient with the same phone number or the same name and date of birth already exists.',
                    'duplicates' => $duplicates,
                    'status_code' => 409,
                ], 409);
            }
        }
        unset($data['confirm_duplicate']);

        $patient = DB::transaction(fn () => Patient::create($data + [
            'patient_number' => NumberSequence::next('PT', null, 6),
            'registered_at' => now(),
            'is_active' => true,
            'created_by' => $request->user()->id,
        ]));

        $this->logActivity("Patient {$patient->patient_number} registered", $patient, ['attributes' => $patient->getAttributes()], 'created', 'patients');

        return $this->createdResponse($patient, 'Patient registered successfully');
    }

    public function show($id)
    {
        $patient = Patient::with('createdBy:id,name')->find($id);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }

        $patient->loadCount('visits');
        $patient->setAttribute('open_visit', $patient->visits()
            ->whereIn('status', VisitStatus::inQueue())
            ->with('currentAssignment.doctor.user:id,name')
            ->latest('visit_at')
            ->first());
        $patient->setAttribute('recent_visits', $patient->visits()
            ->with('currentAssignment.doctor.user:id,name')
            ->latest('visit_at')
            ->limit(10)
            ->get());
        $patient->setAttribute('upcoming_appointments', $patient->appointments()
            ->whereIn('status', [AppointmentStatus::BOOKED, AppointmentStatus::CONFIRMED])
            ->where('ends_at', '>=', now())
            ->with('doctor.user:id,name')
            ->orderBy('scheduled_at')
            ->limit(10)
            ->get());

        return $this->successResponse($patient);
    }

    public function update(Request $request, $id)
    {
        $patient = Patient::find($id);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }

        $this->normalizeName($request);
        $data = $request->validate($this->rules() + ['is_active' => 'sometimes|boolean']);

        $old = $patient->getOriginal();
        $patient->update($data);
        $changes = $patient->getChanges();
        unset($changes['updated_at']);

        if ($changes) {
            $this->logActivity(
                "Patient {$patient->patient_number} updated",
                $patient,
                ['old' => array_intersect_key($old, $changes), 'attributes' => $changes],
                'updated',
                'patients'
            );
        }

        return $this->successResponse($patient->fresh(), 'Patient updated successfully');
    }

    /** Soft delete; blocked while the patient is in the queue or has upcoming appointments. */
    public function destroy($id)
    {
        $patient = Patient::find($id);
        if (!$patient) {
            return $this->notFoundResponse('Patient not found');
        }

        if ($patient->visits()->whereIn('status', VisitStatus::inQueue())->exists()) {
            return $this->errorResponse('This patient is in the queue. Finish or cancel the visit first.', [], 422);
        }
        if ($patient->appointments()->whereIn('status', [AppointmentStatus::BOOKED, AppointmentStatus::CONFIRMED])->where('ends_at', '>=', now())->exists()) {
            return $this->errorResponse('This patient has upcoming appointments. Cancel them first.', [], 422);
        }

        $patient->delete();
        $this->logActivity("Patient {$patient->patient_number} deleted", $patient, ['old' => $patient->getOriginal()], 'deleted', 'patients');

        return $this->successResponse(null, 'Patient deleted');
    }

    private function rules(): array
    {
        return [
            'full_name' => 'required|string|min:2|max:200',
            'sex' => 'required|in:male,female,other,unknown',
            'date_of_birth' => 'nullable|date|before_or_equal:today|after:1900-01-01',
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{5,30}$/'],
            'email' => 'nullable|email|max:150',
            'address' => 'nullable|string|max:255',
            'blood_group' => ['nullable', Rule::in(self::BLOOD_GROUPS)],
            'emergency_contact_name' => 'nullable|string|max:150',
            'emergency_contact_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{5,30}$/'],
            'notes' => 'nullable|string|max:2000',
        ];
    }

    /** Collapses repeated spaces so "Hodan  Ali" and "Hodan Ali" are the same name. */
    private function normalizeName(Request $request): void
    {
        if (is_string($request->input('full_name'))) {
            $request->merge(['full_name' => preg_replace('/\s+/u', ' ', trim($request->input('full_name')))]);
        }
    }

    /** Every word must match part of the name, the phone or the patient number. */
    private function applyPatientSearch(Builder $query, string $term): Builder
    {
        foreach (preg_split('/\s+/', trim($term)) as $word) {
            $like = '%' . addcslashes($word, '%_\\') . '%';
            $query->where(fn ($q) => $q->where('full_name', 'like', $like)
                ->orWhere('phone', 'like', $like)
                ->orWhere('patient_number', 'like', $like));
        }

        return $query;
    }

    private function possibleDuplicates(array $data)
    {
        $phone = $data['phone'] ?? null;
        $dob = $data['date_of_birth'] ?? null;
        if (!$phone && !$dob) {
            return collect();
        }

        return Patient::query()
            ->where(function ($q) use ($phone, $dob, $data) {
                if ($phone) {
                    $q->orWhere('phone', $phone);
                }
                if ($dob) {
                    $q->orWhere(fn ($q) => $q->where('full_name', $data['full_name'])->whereDate('date_of_birth', $dob));
                }
            })
            ->limit(5)
            ->get(self::SUMMARY_COLUMNS);
    }
}

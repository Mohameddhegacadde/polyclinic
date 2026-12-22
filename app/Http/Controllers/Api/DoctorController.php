<?php

namespace App\Http\Controllers\Api;

use App\Enums\AssignmentStatus;
use App\Models\Doctor;
use App\Models\DoctorSchedule;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class DoctorController extends BaseController
{
    protected $model = Doctor::class;

    /** Doctors that can receive patients, for assignment and booking pickers. */
    public function options(Request $request)
    {
        $doctors = Doctor::bookable()
            ->with('user:id,name')
            ->get(['id', 'user_id', 'specialization', 'consultation_fee', 'is_available'])
            ->sortBy(fn (Doctor $d) => $d->user->name)
            ->values()
            ->map(fn (Doctor $d) => [
                'id' => $d->id,
                'name' => $d->user->name,
                'specialization' => $d->specialization,
                'consultation_fee' => $d->consultation_fee,
            ]);

        return $this->successResponse($doctors);
    }

    /** All doctor profiles with schedule and today's workload. */
    public function index(Request $request)
    {
        $doctors = Doctor::with([
            'user:id,name,email,phone,status',
            'schedules' => fn ($q) => $q->where('is_active', true)->orderBy('weekday')->orderBy('start_time'),
        ])
            ->withCount(['assignments as waiting_count' => fn ($q) => $q->where('status', AssignmentStatus::ASSIGNED)])
            ->withCount(['consultations as consultations_today' => fn ($q) => $q->whereDate('consultation_at', today())])
            ->get()
            ->sortBy(fn (Doctor $d) => $d->user?->name)
            ->values();

        return $this->successResponse($doctors);
    }

    /** User accounts with the doctor role that do not have a profile yet. */
    public function candidates()
    {
        $users = User::role('doctor')
            ->where('status', \App\Enums\UserStatus::ACTIVE)
            ->whereDoesntHave('doctor')
            ->orderBy('name')
            ->get(['id', 'name', 'email']);

        return $this->successResponse($users);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules() + [
            'user_id' => ['required', 'integer', Rule::unique('doctors', 'user_id')],
        ]);

        $user = User::find($data['user_id']);
        if (!$user || !$user->hasRole('doctor')) {
            throw ValidationException::withMessages(['user_id' => 'Choose a user account with the doctor role.']);
        }
        if ($user->status !== \App\Enums\UserStatus::ACTIVE) {
            throw ValidationException::withMessages(['user_id' => 'This user account is inactive. Activate it first.']);
        }

        $doctor = Doctor::create($data);
        $this->logActivity("Doctor profile created for {$user->name}", $doctor, ['attributes' => $data], 'created', 'doctors');

        return $this->createdResponse($doctor->load('user:id,name,email'), 'Doctor profile created');
    }

    public function update(Request $request, $id)
    {
        $doctor = Doctor::with('user:id,name')->find($id);
        if (!$doctor) {
            return $this->notFoundResponse('Doctor not found');
        }
        $data = $request->validate($this->rules($doctor->id));

        $old = $doctor->only(array_keys($data));
        $doctor->update($data);
        $this->logActivity("Doctor profile updated for {$doctor->user->name}", $doctor, ['old' => $old, 'attributes' => $data], 'updated', 'doctors');

        return $this->successResponse($doctor, 'Doctor profile updated');
    }

    /**
     * Replaces the weekly working hours. Several blocks per day are allowed
     * (e.g. 08:00–12:00 and 14:00–17:00) but they must not overlap.
     */
    public function syncSchedules(Request $request, int $id)
    {
        $doctor = Doctor::with('user:id,name')->find($id);
        if (!$doctor) {
            return $this->notFoundResponse('Doctor not found');
        }

        $data = $request->validate([
            'schedules' => 'present|array|max:21',
            'schedules.*.weekday' => 'required|integer|between:1,7',
            'schedules.*.start_time' => 'required|date_format:H:i',
            'schedules.*.end_time' => 'required|date_format:H:i|after:schedules.*.start_time',
        ]);

        $blocks = collect($data['schedules'])->sortBy(['weekday', 'start_time'])->values();
        foreach ($blocks->groupBy('weekday') as $day) {
            $day = $day->values();
            for ($i = 1; $i < $day->count(); $i++) {
                if ($day[$i]['start_time'] < $day[$i - 1]['end_time']) {
                    throw ValidationException::withMessages(['schedules' => 'Working hours on the same day must not overlap.']);
                }
            }
        }

        DB::transaction(function () use ($doctor, $blocks) {
            DoctorSchedule::where('doctor_id', $doctor->id)->delete();
            foreach ($blocks as $b) {
                DoctorSchedule::create($b + ['doctor_id' => $doctor->id, 'is_active' => true]);
            }
        });

        $this->logActivity("Working hours updated for {$doctor->user->name}", $doctor, ['schedules' => $blocks->all()], 'updated', 'doctors');

        return $this->successResponse(
            $doctor->schedules()->where('is_active', true)->orderBy('weekday')->orderBy('start_time')->get(),
            'Working hours saved'
        );
    }

    private function rules(?int $ignoreId = null): array
    {
        return [
            'license_number' => ['nullable', 'string', 'max:80', Rule::unique('doctors', 'license_number')->ignore($ignoreId)],
            'specialization' => 'nullable|string|max:120',
            'consultation_fee' => 'required|numeric|min:0|max:1000000',
            'is_available' => 'required|boolean',
        ];
    }
}

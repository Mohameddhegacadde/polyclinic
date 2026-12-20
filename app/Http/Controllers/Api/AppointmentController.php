<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Services\AppointmentService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AppointmentController extends BaseController
{
    protected $model = Appointment::class;

    private const RELATIONS = [
        'patient:id,patient_number,full_name,sex,date_of_birth,phone,is_active',
        'doctor:id,user_id,specialization',
        'doctor.user:id,name',
        'visit:id,appointment_id,visit_number,status',
    ];

    public function __construct(private AppointmentService $appointments)
    {
    }

    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
            'status' => ['nullable', Rule::enum(AppointmentStatus::class)],
            'doctor_id' => 'nullable|integer',
            'patient_id' => 'nullable|integer',
        ]);

        $query = Appointment::with(self::RELATIONS)
            ->when($request->filled('date_from'), fn ($q) => $q->where('scheduled_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('scheduled_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('doctor_id'), fn ($q) => $q->where('doctor_id', $request->integer('doctor_id')))
            ->when($request->filled('patient_id'), fn ($q) => $q->where('patient_id', $request->integer('patient_id')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('appointment_number', 'like', $like)
                    ->orWhereHas('patient', fn ($p) => $p->where('patient_number', 'like', $like)
                        ->orWhere('phone', 'like', $like)
                        ->orWhere('full_name', 'like', $like)));
            })
            ->orderBy('scheduled_at')
            ->orderBy('id');

        return $this->paginateResponse($query, $request, 25);
    }

    /** A doctor's booked slots on one day, so the booking form can show what is taken. */
    public function doctorDay(Request $request)
    {
        $data = $request->validate([
            'doctor_id' => 'required|integer',
            'date' => 'required|date',
            'ignore_id' => 'nullable|integer',
        ]);

        $date = $request->date('date');
        $slots = Appointment::with('patient:id,full_name')
            ->where('doctor_id', $data['doctor_id'])
            ->whereIn('status', AppointmentStatus::active())
            ->whereBetween('scheduled_at', [$date->copy()->startOfDay(), $date->copy()->endOfDay()])
            ->when($data['ignore_id'] ?? null, fn ($q, $id) => $q->whereKeyNot($id))
            ->orderBy('scheduled_at')
            ->get(['id', 'appointment_number', 'patient_id', 'scheduled_at', 'ends_at', 'status']);

        $schedules = \App\Models\DoctorSchedule::where('doctor_id', $data['doctor_id'])
            ->where('is_active', true)
            ->orderBy('weekday')
            ->orderBy('start_time')
            ->get(['weekday', 'start_time', 'end_time', 'effective_from', 'effective_to']);

        return $this->successResponse(['appointments' => $slots, 'schedules' => $schedules]);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules() + ['patient_id' => 'required|integer|exists:patients,id']);

        $appointment = $this->appointments->book($data, $request->user());
        $appointment->load(self::RELATIONS);
        $this->logActivity(
            "Appointment {$appointment->appointment_number} booked for {$appointment->patient->full_name} with {$appointment->doctor->user->name}",
            $appointment,
            ['attributes' => $appointment->getAttributes()],
            'created',
            'appointments'
        );

        return $this->createdResponse($appointment, 'Appointment booked');
    }

    public function show($id)
    {
        $appointment = Appointment::with([...self::RELATIONS, 'bookedBy:id,name', 'cancelledBy:id,name'])->find($id);

        return $appointment ? $this->successResponse($appointment) : $this->notFoundResponse('Appointment not found');
    }

    /** Reschedule: change doctor, time, duration, reason or notes. */
    public function update(Request $request, $id)
    {
        $appointment = Appointment::find($id);
        if (!$appointment) {
            return $this->notFoundResponse('Appointment not found');
        }

        $data = $request->validate($this->rules());
        $old = $appointment->only(['doctor_id', 'scheduled_at', 'duration_minutes', 'reason']);

        $appointment = $this->appointments->reschedule($appointment, $data)->load(self::RELATIONS);
        $this->logActivity(
            "Appointment {$appointment->appointment_number} rescheduled",
            $appointment,
            ['old' => $old, 'attributes' => $appointment->only(['doctor_id', 'scheduled_at', 'duration_minutes', 'reason'])],
            'updated',
            'appointments'
        );

        return $this->successResponse($appointment, 'Appointment updated');
    }

    public function confirm(int $id)
    {
        return $this->transition($id, fn (Appointment $a) => $this->appointments->confirm($a), 'confirmed', 'Appointment confirmed');
    }

    public function cancel(Request $request, int $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);

        return $this->transition(
            $id,
            fn (Appointment $a) => $this->appointments->cancel($a, $data['reason'], $request->user()),
            'cancelled',
            'Appointment cancelled',
            ['reason' => $data['reason']]
        );
    }

    public function noShow(int $id)
    {
        return $this->transition($id, fn (Appointment $a) => $this->appointments->markNoShow($a), 'no_show', 'Marked as no-show');
    }

    public function checkIn(Request $request, int $id)
    {
        $data = $request->validate(['chief_complaint' => 'nullable|string|max:1000']);

        $appointment = Appointment::with('patient')->find($id);
        if (!$appointment) {
            return $this->notFoundResponse('Appointment not found');
        }

        $visit = $this->appointments->checkIn($appointment, $request->user(), $data['chief_complaint'] ?? null);
        $this->logActivity(
            "Appointment {$appointment->appointment_number} checked in (visit {$visit->visit_number})",
            $appointment,
            ['visit_id' => $visit->id],
            'checked_in',
            'appointments'
        );

        return $this->createdResponse(['visit_id' => $visit->id, 'visit_number' => $visit->visit_number], 'Patient checked in');
    }

    private function transition(int $id, callable $action, string $event, string $message, array $properties = [])
    {
        $appointment = Appointment::find($id);
        if (!$appointment) {
            return $this->notFoundResponse('Appointment not found');
        }

        $appointment = $action($appointment)->load(self::RELATIONS);
        $this->logActivity("Appointment {$appointment->appointment_number} " . str_replace('_', '-', $event), $appointment, $properties, $event, 'appointments');

        return $this->successResponse($appointment, $message);
    }

    private function rules(): array
    {
        return [
            'doctor_id' => 'required|integer',
            'scheduled_at' => 'required|date_format:Y-m-d H:i|after:now',
            'duration_minutes' => 'required|integer|between:5,240',
            'reason' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:1000',
        ];
    }
}

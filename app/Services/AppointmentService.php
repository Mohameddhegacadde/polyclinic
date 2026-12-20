<?php

namespace App\Services;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\Doctor;
use App\Models\DoctorSchedule;
use App\Models\Patient;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Booking rules: the doctor must be available, inside working hours (when a
 * schedule exists), and neither the doctor nor the patient may be double-booked.
 */
class AppointmentService
{
    public function __construct(private VisitService $visits)
    {
    }

    /** @param array{patient_id:int, doctor_id:int, scheduled_at:string, duration_minutes:int, reason?:?string, notes?:?string} $data */
    public function book(array $data, User $by): Appointment
    {
        return DB::transaction(function () use ($data, $by) {
            $patient = Patient::find($data['patient_id']);
            if (!$patient || !$patient->is_active) {
                throw ValidationException::withMessages(['patient_id' => 'This patient record is inactive.']);
            }

            [$start, $end] = $this->slot($data);
            $doctor = $this->lockDoctor((int) $data['doctor_id']);
            $this->ensureSlotIsFree($doctor, $patient->id, $start, $end);

            return Appointment::create([
                'appointment_number' => NumberSequence::next('AP', now()->format('Ymd')),
                'patient_id' => $patient->id,
                'doctor_id' => $doctor->id,
                'scheduled_at' => $start,
                'duration_minutes' => $data['duration_minutes'],
                'ends_at' => $end,
                'status' => AppointmentStatus::BOOKED,
                'reason' => $data['reason'] ?? null,
                'notes' => $data['notes'] ?? null,
                'booked_by' => $by->id,
            ]);
        });
    }

    public function reschedule(Appointment $appointment, array $data): Appointment
    {
        return DB::transaction(function () use ($appointment, $data) {
            $appointment = $this->lockPending($appointment, 'scheduled_at');

            [$start, $end] = $this->slot($data);
            $doctor = $this->lockDoctor((int) $data['doctor_id']);
            $this->ensureSlotIsFree($doctor, $appointment->patient_id, $start, $end, $appointment->id);

            $appointment->update([
                'doctor_id' => $doctor->id,
                'scheduled_at' => $start,
                'duration_minutes' => $data['duration_minutes'],
                'ends_at' => $end,
                'reason' => $data['reason'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            return $appointment;
        });
    }

    public function confirm(Appointment $appointment): Appointment
    {
        return DB::transaction(function () use ($appointment) {
            $appointment = $this->lockPending($appointment);
            if ($appointment->status !== AppointmentStatus::BOOKED) {
                throw ValidationException::withMessages(['status' => 'This appointment is already confirmed.']);
            }
            $appointment->update(['status' => AppointmentStatus::CONFIRMED, 'confirmed_at' => now()]);

            return $appointment;
        });
    }

    public function cancel(Appointment $appointment, string $reason, User $by): Appointment
    {
        return DB::transaction(function () use ($appointment, $reason, $by) {
            $appointment = $this->lockPending($appointment);
            $appointment->update([
                'status' => AppointmentStatus::CANCELLED,
                'cancelled_at' => now(),
                'cancelled_by' => $by->id,
                'cancellation_reason' => $reason,
            ]);

            return $appointment;
        });
    }

    public function markNoShow(Appointment $appointment): Appointment
    {
        return DB::transaction(function () use ($appointment) {
            $appointment = $this->lockPending($appointment);
            if ($appointment->scheduled_at->isFuture()) {
                throw ValidationException::withMessages(['status' => 'An appointment can only be marked as no-show after its start time.']);
            }
            $appointment->update(['status' => AppointmentStatus::NO_SHOW]);

            return $appointment;
        });
    }

    /** Patient arrived: open a visit assigned to the appointment's doctor. */
    public function checkIn(Appointment $appointment, User $by, ?string $chiefComplaint = null)
    {
        return DB::transaction(function () use ($appointment, $by, $chiefComplaint) {
            $appointment = $this->lockPending($appointment);
            if (!$appointment->scheduled_at->isToday()) {
                throw ValidationException::withMessages([
                    'status' => 'Only today\'s appointments can be checked in. Reschedule it first.',
                ]);
            }

            $visit = $this->visits->checkIn($appointment->patient, [
                'visit_type' => 'appointment',
                'chief_complaint' => $chiefComplaint ?: $appointment->reason,
                'doctor_id' => $appointment->doctor_id,
            ], $by, $appointment);

            $appointment->update(['status' => AppointmentStatus::ARRIVED]);

            return $visit;
        });
    }

    /** @return array{0: Carbon, 1: Carbon} */
    private function slot(array $data): array
    {
        $start = Carbon::parse($data['scheduled_at'])->seconds(0);

        return [$start, $start->copy()->addMinutes((int) $data['duration_minutes'])];
    }

    /** Locking the doctor row serialises bookings for that doctor (no race between overlap check and insert). */
    private function lockDoctor(int $doctorId): Doctor
    {
        $this->visits->bookableDoctor($doctorId);

        return Doctor::with('user')->whereKey($doctorId)->lockForUpdate()->firstOrFail();
    }

    private function lockPending(Appointment $appointment, string $field = 'status'): Appointment
    {
        $appointment = Appointment::whereKey($appointment->id)->lockForUpdate()->firstOrFail();
        if (!$appointment->status->isPending()) {
            throw ValidationException::withMessages([
                $field => 'This appointment is ' . str_replace('_', ' ', $appointment->status->value) . ' and can no longer be changed.',
            ]);
        }

        return $appointment;
    }

    private function ensureSlotIsFree(Doctor $doctor, int $patientId, Carbon $start, Carbon $end, ?int $ignoreId = null): void
    {
        $this->ensureWithinSchedule($doctor, $start, $end);

        $overlapping = fn () => Appointment::whereIn('status', AppointmentStatus::active())
            ->where('scheduled_at', '<', $end)
            ->where('ends_at', '>', $start)
            ->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId));

        $clash = $overlapping()->where('doctor_id', $doctor->id)->orderBy('scheduled_at')->first();
        if ($clash) {
            throw ValidationException::withMessages([
                'scheduled_at' => sprintf(
                    '%s already has an appointment from %s to %s.',
                    $doctor->user->name,
                    $clash->scheduled_at->format('H:i'),
                    $clash->ends_at->format('H:i')
                ),
            ]);
        }

        $patientClash = $overlapping()->where('patient_id', $patientId)->first();
        if ($patientClash) {
            throw ValidationException::withMessages([
                'scheduled_at' => "The patient already has appointment {$patientClash->appointment_number} at this time.",
            ]);
        }
    }

    /**
     * A doctor without any active schedule rows is bookable at any time.
     * Once schedules exist, the appointment must fit inside one for that weekday.
     */
    private function ensureWithinSchedule(Doctor $doctor, Carbon $start, Carbon $end): void
    {
        if (!$start->isSameDay($end->copy()->subSecond())) {
            throw ValidationException::withMessages(['duration_minutes' => 'An appointment must end on the same day it starts.']);
        }

        $schedules = DoctorSchedule::where('doctor_id', $doctor->id)->where('is_active', true)->get();
        if ($schedules->isEmpty()) {
            return;
        }

        $date = $start->toDateString();
        $today = $schedules->filter(fn (DoctorSchedule $s) => $s->weekday === $start->dayOfWeekIso
            && (!$s->effective_from || $s->effective_from->toDateString() <= $date)
            && (!$s->effective_to || $s->effective_to->toDateString() >= $date));

        $from = $start->format('H:i:s');
        $to = $end->format('H:i:s');
        if ($today->contains(fn (DoctorSchedule $s) => $s->start_time <= $from && $s->end_time >= $to)) {
            return;
        }

        $hours = $today->map(fn ($s) => substr($s->start_time, 0, 5) . '–' . substr($s->end_time, 0, 5))->implode(', ');
        throw ValidationException::withMessages([
            'scheduled_at' => $hours
                ? "{$doctor->user->name} works {$hours} on {$start->format('l')}s."
                : "{$doctor->user->name} does not work on {$start->format('l')}s.",
        ]);
    }
}

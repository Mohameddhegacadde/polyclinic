<?php

namespace App\Services;

use App\Enums\AppointmentStatus;
use App\Enums\AssignmentStatus;
use App\Enums\PrescriptionStatus;
use App\Enums\VisitStatus;
use App\Enums\VisitType;
use App\Models\Dispensing;
use App\Models\Appointment;
use App\Models\DoctorAssignment;
use App\Models\MedicineBatch;
use App\Models\Patient;
use App\Models\PatientVisit;
use App\Models\Payment;
use App\Models\PharmacySale;
use App\Models\Prescription;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Builds the dashboard for a user. Each section is included only when the user
 * holds the permission for that department, so one endpoint serves every role.
 */
class DashboardService
{
    public const EXPIRY_WINDOW_DAYS = 90;

    public function forUser(User $user): array
    {
        $sections = [];

        // Sections follow the department's working permissions, not the read-only
        // ones (doctors may view patients/medicines but get their own section).
        if ($user->can('manage visits') || $user->can('create patients')) {
            $sections['reception'] = $this->reception();
        }

        if ($user->can('manage consultations') && $user->doctor) {
            $sections['doctor'] = $this->doctor($user->doctor->id);
        }

        if ($user->can('dispense prescriptions') || $user->can('manage medicines')) {
            $sections['pharmacy'] = $this->pharmacy();
        }

        if ($user->can('view invoices')) {
            $sections['finance'] = $this->finance();
        }

        $charts = $this->charts($user);
        if ($charts) {
            $sections['charts'] = $charts;
        }

        return $sections;
    }

    /**
     * Series for the dashboard charts. Every day in the range is present (zero
     * when nothing happened), so the frontend never has to fill gaps.
     */
    private function charts(User $user): array
    {
        $charts = [];

        if ($user->can('view visits')) {
            $from = today()->subDays(13);
            $perDay = PatientVisit::where('visit_at', '>=', $from)
                ->where('status', '!=', VisitStatus::CANCELLED)
                ->selectRaw('DATE(visit_at) as day, COUNT(*) as total')
                ->groupBy('day')
                ->pluck('total', 'day');
            $charts['visits_by_day'] = $this->fillDays($from, 14, $perDay);

            $byType = PatientVisit::where('visit_at', '>=', today()->subDays(29))
                ->where('status', '!=', VisitStatus::CANCELLED)
                ->selectRaw('visit_type, COUNT(*) as total')
                ->groupBy('visit_type')
                ->pluck('total', 'visit_type');
            $charts['visits_by_type'] = collect(VisitType::cases())
                ->map(fn (VisitType $t) => ['type' => $t->value, 'total' => (int) ($byType[$t->value] ?? 0)])
                ->values()
                ->all();
        }

        if ($user->can('view appointments')) {
            $perDay = Appointment::whereIn('status', AppointmentStatus::active())
                ->whereBetween('scheduled_at', [today(), today()->addDays(6)->endOfDay()])
                ->selectRaw('DATE(scheduled_at) as day, COUNT(*) as total')
                ->groupBy('day')
                ->pluck('total', 'day');
            $charts['appointments_next_7_days'] = $this->fillDays(today(), 7, $perDay);
        }

        return $charts;
    }

    private function fillDays($from, int $days, $totals): array
    {
        return collect(range(0, $days - 1))
            ->map(function (int $i) use ($from, $totals) {
                $day = $from->copy()->addDays($i)->toDateString();
                return ['date' => $day, 'total' => (int) ($totals[$day] ?? 0)];
            })
            ->all();
    }

    private function reception(): array
    {
        $today = today();

        return [
            'total_patients' => Patient::count(),
            'patients_today' => Patient::whereDate('registered_at', $today)->count(),
            'visits_today' => PatientVisit::whereDate('visit_at', $today)->count(),
            'waiting' => PatientVisit::where('status', VisitStatus::WAITING)->count(),
            'with_doctor' => PatientVisit::whereIn('status', [VisitStatus::ASSIGNED, VisitStatus::IN_CONSULTATION])->count(),
            'completed_today' => PatientVisit::where('status', VisitStatus::COMPLETED)->whereDate('updated_at', $today)->count(),
            'appointments_today' => Appointment::whereIn('status', AppointmentStatus::active())->whereDate('scheduled_at', $today)->count(),
            'appointments_pending_today' => Appointment::whereIn('status', [AppointmentStatus::BOOKED, AppointmentStatus::CONFIRMED])->whereDate('scheduled_at', $today)->count(),
        ];
    }

    private function doctor(int $doctorId): array
    {
        $today = today();
        $mine = fn () => DoctorAssignment::where('doctor_id', $doctorId);

        return [
            'assigned_today' => $mine()->whereDate('assigned_at', $today)->count(),
            'waiting' => $mine()->where('status', AssignmentStatus::ASSIGNED)->count(),
            'in_consultation' => $mine()->where('status', AssignmentStatus::IN_PROGRESS)->count(),
            'completed_today' => $mine()->where('status', AssignmentStatus::COMPLETED)->whereDate('updated_at', $today)->count(),
            'pending_prescriptions' => Prescription::whereIn('status', PrescriptionStatus::open())
                ->whereHas('consultation', fn ($q) => $q->where('doctor_id', $doctorId))
                ->count(),
        ];
    }

    private function pharmacy(): array
    {
        $today = today();

        // Stock per active medicine, counting only non-expired batches.
        $stockPerMedicine = DB::table('medicines as m')
            ->leftJoin('medicine_batches as b', function ($join) use ($today) {
                $join->on('b.medicine_id', '=', 'm.id')
                    ->where(fn ($q) => $q->whereNull('b.expiry_date')->orWhere('b.expiry_date', '>=', $today));
            })
            ->whereNull('m.deleted_at')
            ->where('m.is_active', true)
            ->groupBy('m.id', 'm.reorder_level')
            ->select('m.id', 'm.reorder_level', DB::raw('COALESCE(SUM(b.quantity_on_hand), 0) as stock'));

        $stock = DB::query()->fromSub($stockPerMedicine, 's')->selectRaw('
            COUNT(*) as total_medicines,
            COALESCE(SUM(CASE WHEN stock > 0 THEN 1 ELSE 0 END), 0) as in_stock,
            COALESCE(SUM(CASE WHEN stock > 0 AND stock <= reorder_level THEN 1 ELSE 0 END), 0) as low_stock,
            COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) as out_of_stock
        ')->first();

        return [
            'total_medicines' => (int) $stock->total_medicines,
            'in_stock' => (int) $stock->in_stock,
            'low_stock' => (int) $stock->low_stock,
            'out_of_stock' => (int) $stock->out_of_stock,
            'expiring_soon' => MedicineBatch::where('quantity_on_hand', '>', 0)
                ->whereBetween('expiry_date', [$today, $today->copy()->addDays(self::EXPIRY_WINDOW_DAYS)])
                ->count(),
            'prescriptions_today' => Prescription::where('status', '!=', PrescriptionStatus::DRAFT)->whereDate('prescribed_at', $today)->count(),
            'pending_prescriptions' => Prescription::whereIn('status', PrescriptionStatus::open())->count(),
            'dispensed_today' => Dispensing::where('status', '!=', 'cancelled')->whereDate('dispensed_at', $today)->count(),
            'sales_today' => (float) PharmacySale::where('status', 'completed')->whereDate('sale_at', $today)->sum('total_amount'),
        ];
    }

    private function finance(): array
    {
        $today = Payment::where('status', 'completed')->whereDate('payment_date', today());

        return [
            'payments_today' => (float) (clone $today)->sum('amount'),
            'payments_count_today' => (clone $today)->count(),
        ];
    }
}

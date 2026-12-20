<?php

namespace App\Http\Controllers\Api;

use App\Enums\PrescriptionStatus;
use App\Models\Prescription;
use App\Services\ConsultationService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PrescriptionController extends BaseController
{
    protected $model = Prescription::class;

    private const RELATIONS = [
        'consultation:id,visit_id,doctor_id',
        'consultation.doctor:id,user_id', 'consultation.doctor.user:id,name',
        'consultation.visit:id,patient_id,visit_number',
        'consultation.visit.patient:id,patient_number,full_name,sex,date_of_birth',
    ];

    public function __construct(private ConsultationService $consultations)
    {
    }

    /** Submitted prescriptions (drafts belong to an open consultation and are not listed). */
    public function index(Request $request)
    {
        $request->validate([
            'q' => 'nullable|string|max:100',
            'status' => ['nullable', Rule::enum(PrescriptionStatus::class)],
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date|after_or_equal:date_from',
            'mine' => 'nullable|boolean',
        ]);

        $doctorId = $request->boolean('mine') ? ($request->user()->doctor?->id ?? 0) : null;

        $query = Prescription::with(self::RELATIONS)
            ->withCount('items')
            ->where('status', '!=', PrescriptionStatus::DRAFT)
            ->when($doctorId, fn ($q) => $q->whereHas('consultation', fn ($c) => $c->where('doctor_id', $doctorId)))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('date_from'), fn ($q) => $q->where('prescribed_at', '>=', $request->date('date_from')->startOfDay()))
            ->when($request->filled('date_to'), fn ($q) => $q->where('prescribed_at', '<=', $request->date('date_to')->endOfDay()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('prescription_number', 'like', $like)
                    ->orWhereHas('consultation.visit.patient', fn ($p) => $p->where('full_name', 'like', $like)->orWhere('patient_number', 'like', $like)));
            })
            ->orderByDesc('prescribed_at')
            ->orderByDesc('id');

        return $this->paginateResponse($query, $request);
    }

    public function show($id)
    {
        $doctorId = request()->user()->doctor?->id;
        $prescription = Prescription::with([
            ...self::RELATIONS,
            'items.medicine' => fn ($q) => $q->withAvailableStock(),
            'items.medicine.unit:id,unit_name,abbreviation',
            'cancelledBy:id,name',
        ])->find($id);

        if (!$prescription) {
            return $this->notFoundResponse('Prescription not found');
        }
        $prescription->setAttribute('is_own', $doctorId !== null && $prescription->consultation?->doctor_id === $doctorId);

        return $this->successResponse($prescription);
    }

    public function cancel(Request $request, int $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:255']);
        $prescription = Prescription::with('consultation')->find($id);
        if (!$prescription) {
            return $this->notFoundResponse('Prescription not found');
        }
        if ($prescription->consultation->doctor_id !== $request->user()->doctor?->id) {
            return $this->forbiddenResponse('Only the prescribing doctor can cancel this prescription.');
        }

        $prescription = $this->consultations->cancelPrescription($prescription, $data['reason'], $request->user());
        $this->logActivity("Prescription {$prescription->prescription_number} cancelled", $prescription, ['reason' => $data['reason']], 'cancelled', 'prescriptions');

        return $this->successResponse($prescription->load(self::RELATIONS), 'Prescription cancelled');
    }
}

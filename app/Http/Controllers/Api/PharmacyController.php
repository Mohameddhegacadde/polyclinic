<?php

namespace App\Http\Controllers\Api;

use App\Enums\PrescriptionStatus;
use App\Models\Dispensing;
use App\Models\MedicineBatch;
use App\Models\PatientAllergy;
use App\Models\Prescription;
use App\Services\PharmacyService;
use Illuminate\Http\Request;

/** Pharmacist side of a prescription: the queue and dispensing. */
class PharmacyController extends BaseController
{
    protected $model = Prescription::class;

    private const RELATIONS = [
        'consultation:id,visit_id,doctor_id',
        'consultation.doctor:id,user_id', 'consultation.doctor.user:id,name',
        'consultation.visit:id,patient_id,visit_number',
        'consultation.visit.patient:id,patient_number,full_name,sex,date_of_birth',
    ];

    public function __construct(private PharmacyService $pharmacy)
    {
    }

    /** Open prescriptions, oldest first (first come, first served). */
    public function queue(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:100', 'status' => 'nullable|in:' . implode(',', PrescriptionStatus::open())]);

        $query = Prescription::with(self::RELATIONS)
            ->withCount('items')
            ->whereIn('status', $request->filled('status') ? [$request->input('status')] : PrescriptionStatus::open())
            ->when($request->filled('q'), function ($q) use ($request) {
                $like = '%' . addcslashes($request->input('q'), '%_\\') . '%';
                $q->where(fn ($w) => $w->where('prescription_number', 'like', $like)
                    ->orWhereHas('consultation.visit.patient', fn ($p) => $p->where('full_name', 'like', $like)->orWhere('patient_number', 'like', $like)));
            })
            ->orderBy('submitted_at')
            ->orderBy('id');

        $result = $query->paginate(min((int) $request->input('per_page', 15), 100));

        // Allergy flag per patient, for the queue badge.
        $patientIds = $result->getCollection()->pluck('consultation.visit.patient_id')->filter()->unique();
        $allergic = PatientAllergy::whereIn('patient_id', $patientIds)->where('is_active', true)->pluck('patient_id')->flip();
        $result->getCollection()->each(fn ($p) => $p->setAttribute('has_allergies', $allergic->has($p->consultation?->visit?->patient_id)));

        return response()->json($result);
    }

    /** Everything the dispensing screen needs: lines, what is left, stock, batches to be used. */
    public function show($id)
    {
        $prescription = Prescription::with([
            ...self::RELATIONS,
            'items.medicine' => fn ($q) => $q->withAvailableStock(),
            'items.medicine.unit:id,unit_name,abbreviation',
            'dispensings' => fn ($q) => $q->with(['dispenser:id,name', 'items.batch:id,batch_number,expiry_date'])->orderByDesc('id'),
        ])->find($id);

        if (!$prescription) {
            return $this->notFoundResponse('Prescription not found');
        }

        $done = $this->pharmacy->dispensedByItem($prescription->id);
        $prescription->items->each(function ($item) use ($done) {
            $dispensed = $done[$item->id] ?? 0;
            $item->setAttribute('quantity_dispensed', $dispensed);
            $item->setAttribute('quantity_remaining', max(0, round((float) $item->quantity_prescribed - $dispensed, 3)));

            // Batches in the order they will be used (FEFO).
            $item->setAttribute('batches', MedicineBatch::where('medicine_id', $item->medicine_id)
                ->where('quantity_on_hand', '>', 0)->notExpired()
                ->orderByRaw('expiry_date IS NULL')->orderBy('expiry_date')->orderBy('id')
                ->get(['id', 'batch_number', 'expiry_date', 'quantity_on_hand']));
        });

        $patientId = $prescription->consultation->visit->patient_id;
        $prescription->setAttribute('allergies', PatientAllergy::where('patient_id', $patientId)->where('is_active', true)
            ->get(['id', 'allergen', 'severity', 'reaction', 'allergy_type', 'medicine_id']));

        return $this->successResponse($prescription);
    }

    public function dispense(Request $request, int $id)
    {
        $data = $request->validate([
            'lines' => 'required|array|min:1',
            'lines.*.item_id' => 'required|integer',
            'lines.*.quantity' => 'required|numeric|min:0',
            'notes' => 'nullable|string|max:255',
        ]);

        $prescription = Prescription::with('consultation.visit')->find($id);
        if (!$prescription) {
            return $this->notFoundResponse('Prescription not found');
        }

        $dispensing = $this->pharmacy->dispense($prescription, $data['lines'], $request->user(), $data['notes'] ?? null);

        $this->logActivity(
            "Dispensed {$dispensing->dispensing_number} for prescription {$prescription->prescription_number}",
            $prescription,
            ['dispensing_id' => $dispensing->id, 'status' => $dispensing->status],
            'dispensed',
            'pharmacy'
        );

        return $this->successResponse(
            ['dispensing' => $dispensing->load('items'), 'prescription_status' => $prescription->fresh()->status],
            $dispensing->status === 'completed' ? 'Prescription fully dispensed' : 'Partially dispensed — the rest stays in the queue'
        );
    }
}

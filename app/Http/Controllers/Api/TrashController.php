<?php

namespace App\Http\Controllers\Api;

use App\Models\Diagnosis;
use App\Models\Doctor;
use App\Models\Medicine;
use App\Models\MedicineCategory;
use App\Models\MedicineUnit;
use App\Models\Patient;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * One place to see, restore or permanently remove soft-deleted records of every module.
 * Roles are deleted permanently (not soft) so they are not listed here.
 */
class TrashController extends BaseController
{
    /** type => [model, label, how to name a row] */
    private function types(): array
    {
        return [
            'patients' => [Patient::class, 'Patients', fn ($m) => $m->full_name, fn ($m) => $m->patient_number],
            'users' => [User::class, 'Users', fn ($m) => $m->name, fn ($m) => $m->email],
            'doctors' => [Doctor::class, 'Doctors', fn ($m) => optional($m->user)->name ?? "Doctor #{$m->id}", fn ($m) => $m->specialization],
            'medicines' => [Medicine::class, 'Medicines', fn ($m) => $m->generic_name . ($m->strength ? ' ' . $m->strength : ''), fn ($m) => $m->medicine_code],
            'suppliers' => [Supplier::class, 'Suppliers', fn ($m) => $m->supplier_name, fn ($m) => $m->phone],
            'diagnoses' => [Diagnosis::class, 'Diagnoses', fn ($m) => $m->diagnosis_name ?? $m->name ?? "#{$m->id}", fn ($m) => null],
            'medicine-categories' => [MedicineCategory::class, 'Medicine categories', fn ($m) => $m->category_name, fn ($m) => null],
            'medicine-units' => [MedicineUnit::class, 'Medicine units', fn ($m) => $m->unit_name, fn ($m) => $m->abbreviation],
        ];
    }

    private function resolve(string $type): array
    {
        $types = $this->types();
        abort_unless(isset($types[$type]), 404, 'Unknown record type');

        return $types[$type];
    }

    /** Counts per type for the tab badges. */
    public function summary()
    {
        $out = [];
        foreach ($this->types() as $key => [$model, $label]) {
            $out[] = ['type' => $key, 'label' => $label, 'count' => $model::onlyTrashed()->count()];
        }

        return $this->successResponse($out);
    }

    public function records(Request $request, string $type)
    {
        [$model, , $title, $subtitle] = $this->resolve($type);
        $query = $model::onlyTrashed()->orderByDesc('deleted_at');
        $page = $query->paginate(min((int) $request->input('per_page', 15), 100));
        $page->getCollection()->transform(fn ($m) => [
            'id' => $m->id,
            'title' => $title($m),
            'subtitle' => $subtitle($m),
            'deleted_at' => $m->deleted_at,
        ]);

        return response()->json($page);
    }

    public function restoreRecord(string $type, int $id)
    {
        [$model, $label] = $this->resolve($type);
        $row = $model::onlyTrashed()->find($id);
        if (! $row) {
            return $this->notFoundResponse();
        }
        $row->restore();
        $this->logActivity("{$label} record was restored from trash", $row, [], 'restored');

        return $this->successResponse(null, 'Restored successfully');
    }

    public function forceRecord(string $type, int $id)
    {
        [$model, $label] = $this->resolve($type);
        $row = $model::onlyTrashed()->find($id);
        if (! $row) {
            return $this->notFoundResponse();
        }
        try {
            $row->forceDelete();
        } catch (\Illuminate\Database\QueryException $e) {
            return $this->errorResponse('This record is still referenced by other records (visits, prescriptions, stock…) and cannot be removed permanently.', [], 422);
        }
        $this->logActivity("{$label} record was permanently deleted", $row, [], 'force_deleted');

        return $this->noContentResponse('Permanently deleted');
    }
}

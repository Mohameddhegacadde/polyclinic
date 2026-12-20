<?php

namespace App\Models;

use App\Enums\ConsultationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Consultation extends Model
{
    protected $fillable = [
        'visit_id', 'doctor_id', 'consultation_at', 'history_of_present_illness', 'examination_notes',
        'assessment', 'treatment_plan', 'follow_up_date', 'status', 'signed_at',
    ];

    protected $casts = [
        'consultation_at' => 'datetime',
        'follow_up_date' => 'date:Y-m-d',
        'signed_at' => 'datetime',
        'status' => ConsultationStatus::class,
    ];

    public function visit(): BelongsTo
    {
        return $this->belongsTo(PatientVisit::class, 'visit_id');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(Doctor::class)->withTrashed();
    }

    public function diagnoses(): BelongsToMany
    {
        return $this->belongsToMany(Diagnosis::class, 'consultation_diagnoses')
            ->withPivot(['is_primary', 'notes'])
            ->withTimestamps()
            ->withTrashed();
    }

    public function prescriptions(): HasMany
    {
        return $this->hasMany(Prescription::class);
    }

    /** The prescription being written (one per consultation while in draft). */
    public function prescription(): HasOne
    {
        return $this->hasOne(Prescription::class)->latestOfMany();
    }

    public function isDraft(): bool
    {
        return $this->status === ConsultationStatus::DRAFT;
    }
}

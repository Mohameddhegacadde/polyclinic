<?php

namespace App\Models;

use App\Enums\VisitStatus;
use App\Enums\VisitType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class PatientVisit extends Model
{
    protected $fillable = [
        'patient_id', 'appointment_id', 'visit_number', 'visit_type', 'visit_at', 'chief_complaint', 'status',
        'created_by', 'notes', 'cancelled_at', 'cancelled_by', 'cancellation_reason',
    ];

    protected $casts = [
        'visit_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'status' => VisitStatus::class,
        'visit_type' => VisitType::class,
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class)->withTrashed();
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(DoctorAssignment::class, 'visit_id');
    }

    /** The most recent assignment; earlier ones are kept as transfer history. */
    public function currentAssignment(): HasOne
    {
        return $this->hasOne(DoctorAssignment::class, 'visit_id')->latestOfMany();
    }

    public function vitalSigns(): HasMany
    {
        return $this->hasMany(VitalSign::class, 'visit_id');
    }

    public function latestVitals(): HasOne
    {
        return $this->hasOne(VitalSign::class, 'visit_id')->latestOfMany('measured_at');
    }

    public function consultation(): HasOne
    {
        return $this->hasOne(Consultation::class, 'visit_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }
}

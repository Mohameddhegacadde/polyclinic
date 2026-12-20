<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VitalSign extends Model
{
    protected $fillable = [
        'visit_id', 'recorded_by', 'measured_at', 'temperature_c', 'systolic_bp', 'diastolic_bp', 'pulse_bpm',
        'respiratory_rate', 'oxygen_saturation', 'weight_kg', 'height_cm', 'notes',
    ];

    protected $casts = [
        'measured_at' => 'datetime',
        'temperature_c' => 'float',
        'oxygen_saturation' => 'float',
        'weight_kg' => 'float',
        'height_cm' => 'float',
        'systolic_bp' => 'integer',
        'diastolic_bp' => 'integer',
        'pulse_bpm' => 'integer',
        'respiratory_rate' => 'integer',
    ];

    public function visit(): BelongsTo
    {
        return $this->belongsTo(PatientVisit::class, 'visit_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

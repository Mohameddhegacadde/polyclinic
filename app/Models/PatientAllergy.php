<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PatientAllergy extends Model
{
    public const TYPES = ['drug', 'food', 'environmental', 'other'];
    public const SEVERITIES = ['mild', 'moderate', 'severe', 'life_threatening'];

    protected $fillable = [
        'patient_id', 'allergy_type', 'allergen', 'medicine_id', 'reaction', 'severity', 'noted_on', 'is_active', 'recorded_by',
    ];

    protected $casts = [
        'noted_on' => 'date:Y-m-d',
        'is_active' => 'boolean',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class)->withTrashed();
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

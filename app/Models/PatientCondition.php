<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PatientCondition extends Model
{
    public const TYPES = ['chronic', 'past_illness', 'surgery', 'family_history'];
    public const STATUSES = ['active', 'resolved'];

    protected $fillable = [
        'patient_id', 'condition_type', 'condition_name', 'diagnosis_id', 'onset_date', 'status', 'notes', 'recorded_by',
    ];

    protected $casts = ['onset_date' => 'date:Y-m-d'];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function diagnosis(): BelongsTo
    {
        return $this->belongsTo(Diagnosis::class)->withTrashed();
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

<?php

namespace App\Models;

use App\Enums\PrescriptionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Prescription extends Model
{
    protected $fillable = [
        'consultation_id', 'prescription_number', 'prescribed_at', 'status', 'instructions',
        'submitted_at', 'cancelled_at', 'cancelled_by', 'cancel_reason',
    ];

    protected $casts = [
        'prescribed_at' => 'datetime',
        'submitted_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'status' => PrescriptionStatus::class,
    ];

    public function consultation(): BelongsTo
    {
        return $this->belongsTo(Consultation::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(PrescriptionItem::class);
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function dispensings(): HasMany
    {
        return $this->hasMany(Dispensing::class);
    }
}

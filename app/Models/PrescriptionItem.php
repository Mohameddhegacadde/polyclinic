<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PrescriptionItem extends Model
{
    protected $fillable = [
        'prescription_id', 'medicine_id', 'dose', 'route', 'frequency', 'duration', 'quantity_prescribed', 'instructions',
    ];

    protected $casts = ['quantity_prescribed' => 'decimal:3'];

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class)->withTrashed();
    }

    public function dispensingItems(): HasMany
    {
        return $this->hasMany(DispensingItem::class);
    }
}

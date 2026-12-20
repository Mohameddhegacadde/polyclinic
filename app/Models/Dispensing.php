<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Dispensing extends Model
{
    protected $fillable = ['prescription_id', 'dispensing_number', 'dispensed_at', 'dispensed_by', 'status', 'invoice_id', 'notes'];

    protected $casts = ['dispensed_at' => 'datetime'];

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }
}

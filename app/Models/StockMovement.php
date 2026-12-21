<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    protected $fillable = [
        'medicine_id', 'batch_id', 'movement_type', 'reference_type', 'reference_id',
        'quantity_in', 'quantity_out', 'unit_cost', 'movement_at', 'performed_by', 'notes',
    ];

    protected $casts = ['quantity_in' => 'decimal:3', 'quantity_out' => 'decimal:3', 'unit_cost' => 'decimal:2', 'movement_at' => 'datetime'];

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class)->withTrashed();
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(MedicineBatch::class, 'batch_id');
    }

    public function performer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }
}

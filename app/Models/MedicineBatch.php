<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MedicineBatch extends Model
{
    protected $fillable = [
        'medicine_id', 'purchase_item_id', 'batch_number', 'manufacture_date', 'expiry_date',
        'quantity_received', 'quantity_on_hand', 'unit_cost',
    ];

    protected $casts = [
        'manufacture_date' => 'date',
        'expiry_date' => 'date',
        'quantity_received' => 'decimal:3',
        'quantity_on_hand' => 'decimal:3',
        'unit_cost' => 'decimal:2',
    ];

    public function medicine(): BelongsTo
    {
        return $this->belongsTo(Medicine::class);
    }

    public function scopeNotExpired(Builder $query): Builder
    {
        return $query->where(fn ($q) => $q->whereNull('expiry_date')->orWhere('expiry_date', '>=', today()));
    }
}

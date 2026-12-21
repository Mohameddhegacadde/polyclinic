<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PharmacySale extends Model
{
    protected $fillable = [
        'sale_number', 'patient_id', 'customer_name', 'customer_phone', 'sale_at', 'status',
        'subtotal', 'discount_amount', 'tax_amount', 'total_amount', 'invoice_id', 'created_by', 'notes',
    ];

    protected $casts = [
        'sale_at' => 'datetime',
        'subtotal' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'total_amount' => 'decimal:2',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(PharmacySaleItem::class, 'sale_id');
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class)->withTrashed();
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PharmacySale extends Model
{
    protected $fillable = [
        'sale_number', 'patient_id', 'customer_name', 'customer_phone', 'sale_at', 'status',
        'subtotal', 'discount_amount', 'tax_amount', 'total_amount', 'invoice_id', 'created_by', 'notes',
    ];

    protected $casts = [
        'sale_at' => 'datetime',
        'total_amount' => 'decimal:2',
    ];
}

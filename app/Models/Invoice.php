<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    protected $fillable = [
        'patient_id', 'visit_id', 'invoice_number', 'invoice_type', 'issued_at', 'due_date', 'status', 'currency',
        'subtotal', 'discount_amount', 'tax_amount', 'total_amount', 'notes', 'created_by', 'voided_at', 'voided_by', 'void_reason',
    ];

    protected $casts = [
        'issued_at' => 'datetime', 'due_date' => 'date', 'voided_at' => 'datetime',
        'subtotal' => 'decimal:2', 'discount_amount' => 'decimal:2', 'tax_amount' => 'decimal:2', 'total_amount' => 'decimal:2',
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class)->withTrashed();
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(PatientVisit::class, 'visit_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(PaymentAllocation::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Sum of completed payments allocated to this invoice. */
    public function paidAmount(): float
    {
        return (float) $this->allocations()->whereHas('payment', fn ($p) => $p->where('status', 'completed'))->sum('allocated_amount');
    }
}

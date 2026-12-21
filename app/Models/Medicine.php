<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Medicine extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'category_id', 'unit_id', 'medicine_code', 'barcode', 'generic_name', 'brand_name', 'strength',
        'dosage_form', 'reorder_level', 'default_sale_price', 'is_prescription_required', 'is_active',
    ];

    protected $casts = [
        'reorder_level' => 'decimal:3',
        'default_sale_price' => 'decimal:2',
        'is_prescription_required' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function unit(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(MedicineUnit::class, 'unit_id')->withTrashed();
    }

    public function category(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(MedicineCategory::class, 'category_id')->withTrashed();
    }

    public function batches(): HasMany
    {
        return $this->hasMany(MedicineBatch::class);
    }

    /**
     * Adds `available_stock`: quantity in batches that are not expired.
     */
    public function scopeWithAvailableStock(Builder $query): Builder
    {
        return $query->withSum(['batches as available_stock' => fn ($q) => $q->notExpired()], 'quantity_on_hand');
    }
}

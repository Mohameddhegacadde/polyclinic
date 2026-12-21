<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Expense extends Model
{
    protected $fillable = ['category_id', 'expense_number', 'expense_date', 'description', 'amount', 'payment_method', 'recorded_by', 'status'];

    protected $casts = ['expense_date' => 'datetime', 'amount' => 'decimal:2'];

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'category_id')->withTrashed();
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

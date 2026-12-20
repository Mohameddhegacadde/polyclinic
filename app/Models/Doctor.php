<?php

namespace App\Models;

use App\Enums\UserStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Doctor extends Model
{
    use SoftDeletes;

    protected $fillable = ['user_id', 'license_number', 'specialization', 'consultation_fee', 'is_available'];

    protected $casts = [
        'consultation_fee' => 'decimal:2',
        'is_available' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(DoctorAssignment::class);
    }

    public function consultations(): HasMany
    {
        return $this->hasMany(Consultation::class);
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(DoctorSchedule::class);
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    /** Doctors who can receive patients: marked available and with an active account. */
    public function scopeBookable(Builder $query): Builder
    {
        return $query->where('is_available', true)
            ->whereHas('user', fn ($q) => $q->where('status', UserStatus::ACTIVE));
    }

    public function isBookable(): bool
    {
        return !$this->trashed() && $this->is_available && $this->user?->status === UserStatus::ACTIVE;
    }
}

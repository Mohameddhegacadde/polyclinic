<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Patient extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'patient_number', 'full_name', 'sex', 'date_of_birth',
        'phone', 'email', 'address', 'blood_group', 'emergency_contact_name',
        'emergency_contact_phone', 'notes', 'registered_at', 'is_active', 'created_by',
    ];

    protected $casts = [
        'date_of_birth' => 'date:Y-m-d',
        'registered_at' => 'datetime',
        'is_active' => 'boolean',
    ];

    protected $appends = ['age'];

    /** Age in whole years, or null when the date of birth is unknown. */
    protected function age(): Attribute
    {
        return Attribute::get(fn () => $this->date_of_birth ? (int) $this->date_of_birth->diffInYears(today()) : null);
    }

    public function visits(): HasMany
    {
        return $this->hasMany(PatientVisit::class);
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    public function allergies(): HasMany
    {
        return $this->hasMany(PatientAllergy::class);
    }

    public function conditions(): HasMany
    {
        return $this->hasMany(PatientCondition::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

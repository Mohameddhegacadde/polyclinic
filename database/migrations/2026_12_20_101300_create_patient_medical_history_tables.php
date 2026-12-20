<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Patient-level medical history that outlives a single visit:
 * allergies (checked when prescribing) and conditions (chronic illness, past
 * surgery, family history).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_allergies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('patient_id')->constrained('patients');
            $table->string('allergy_type', 20)->default('drug'); // drug, food, environmental, other
            $table->string('allergen', 150);
            // Optional link to a catalogue medicine so prescribing can match it exactly.
            $table->foreignId('medicine_id')->nullable()->constrained('medicines');
            $table->string('reaction')->nullable();
            $table->string('severity', 20)->default('moderate'); // mild, moderate, severe, life_threatening
            $table->date('noted_on')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();

            $table->index(['patient_id', 'is_active']);
        });

        Schema::create('patient_conditions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('patient_id')->constrained('patients');
            $table->string('condition_type', 20)->default('chronic'); // chronic, past_illness, surgery, family_history
            $table->string('condition_name', 180);
            $table->foreignId('diagnosis_id')->nullable()->constrained('diagnoses');
            $table->date('onset_date')->nullable();
            $table->string('status', 20)->default('active'); // active, resolved
            $table->string('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();

            $table->index(['patient_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_conditions');
        Schema::dropIfExists('patient_allergies');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reception workflow: a patient visit, the doctor assignment(s) for it and vital signs.
 * Workflow statuses are strings validated by PHP enums, so adding a status needs no ALTER.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('patient_id')->constrained('patients');
            $table->string('visit_number', 35)->unique();
            $table->string('visit_type', 20)->default('walk_in'); // walk_in, appointment, follow_up, emergency
            $table->dateTime('visit_at')->useCurrent();
            $table->text('chief_complaint')->nullable();
            $table->string('status', 30)->default('waiting'); // waiting, assigned, in_consultation, awaiting_pharmacy, completed, cancelled
            $table->foreignId('created_by')->constrained('users');
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['status', 'visit_at']);
            $table->index(['patient_id', 'visit_at']);
        });

        // Not unique on visit_id: a reassignment keeps the previous row as history.
        Schema::create('doctor_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visit_id')->constrained('patient_visits');
            $table->foreignId('doctor_id')->constrained('doctors');
            $table->foreignId('assigned_by')->constrained('users');
            $table->dateTime('assigned_at')->useCurrent();
            $table->string('status', 20)->default('assigned'); // assigned, in_progress, completed, transferred, cancelled
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'status', 'assigned_at']);
            $table->index(['visit_id', 'status']);
        });

        Schema::create('vital_signs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visit_id')->constrained('patient_visits');
            $table->foreignId('recorded_by')->constrained('users');
            $table->dateTime('measured_at')->useCurrent();
            $table->decimal('temperature_c', 4, 1)->nullable();
            $table->unsignedSmallInteger('systolic_bp')->nullable();
            $table->unsignedSmallInteger('diastolic_bp')->nullable();
            $table->unsignedSmallInteger('pulse_bpm')->nullable();
            $table->unsignedSmallInteger('respiratory_rate')->nullable();
            $table->decimal('oxygen_saturation', 5, 2)->nullable();
            $table->decimal('weight_kg', 6, 2)->nullable();
            $table->decimal('height_cm', 6, 2)->nullable();
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['visit_id', 'measured_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vital_signs');
        Schema::dropIfExists('doctor_assignments');
        Schema::dropIfExists('patient_visits');
    }
};

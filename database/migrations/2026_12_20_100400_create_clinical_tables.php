<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('consultations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visit_id')->unique()->constrained('patient_visits');
            $table->foreignId('doctor_id')->constrained('doctors');
            $table->dateTime('consultation_at')->useCurrent();
            $table->text('history_of_present_illness')->nullable();
            $table->text('examination_notes')->nullable();
            $table->text('assessment')->nullable();
            $table->text('treatment_plan')->nullable();
            $table->date('follow_up_date')->nullable();
            $table->string('status', 20)->default('draft'); // draft, signed, amended
            $table->dateTime('signed_at')->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'consultation_at']);
        });

        Schema::create('diagnoses', function (Blueprint $table) {
            $table->id();
            $table->string('diagnosis_code', 30)->nullable()->unique();
            $table->string('diagnosis_name', 180);
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('consultation_diagnoses', function (Blueprint $table) {
            $table->foreignId('consultation_id')->constrained('consultations')->cascadeOnDelete();
            $table->foreignId('diagnosis_id')->constrained('diagnoses');
            $table->boolean('is_primary')->default(false);
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->primary(['consultation_id', 'diagnosis_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('consultation_diagnoses');
        Schema::dropIfExists('diagnoses');
        Schema::dropIfExists('consultations');
    }
};

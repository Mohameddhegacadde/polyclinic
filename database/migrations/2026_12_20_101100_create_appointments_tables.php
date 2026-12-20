<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Appointments, gap-free document numbering, and the visit fields that
 * appointments and visit cancellation need.
 */
return new class extends Migration
{
    public function up(): void
    {
        // One row per numbering series (e.g. "PT", "VS-20261220"). The row is
        // locked while the next number is taken, so two users never get the same one.
        Schema::create('number_sequences', function (Blueprint $table) {
            $table->id();
            $table->string('key', 40)->unique();
            $table->unsignedInteger('last_value')->default(0);
            $table->timestamps();
        });

        Schema::create('appointments', function (Blueprint $table) {
            $table->id();
            $table->string('appointment_number', 35)->unique();
            $table->foreignId('patient_id')->constrained('patients');
            $table->foreignId('doctor_id')->constrained('doctors');
            $table->dateTime('scheduled_at');
            $table->unsignedSmallInteger('duration_minutes')->default(15);
            // Stored (scheduled_at + duration) so overlap checks can use an index.
            $table->dateTime('ends_at');
            $table->string('status', 20)->default('booked'); // booked, confirmed, arrived, cancelled, no_show
            $table->string('reason')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('booked_by')->constrained('users');
            $table->dateTime('confirmed_at')->nullable();
            $table->dateTime('cancelled_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users');
            $table->string('cancellation_reason')->nullable();
            $table->timestamps();

            $table->index(['doctor_id', 'scheduled_at']);
            $table->index(['patient_id', 'scheduled_at']);
            $table->index(['status', 'scheduled_at']);
        });

        DB::statement('ALTER TABLE appointments ADD CONSTRAINT chk_appointment_duration CHECK (duration_minutes BETWEEN 5 AND 480)');
        DB::statement('ALTER TABLE appointments ADD CONSTRAINT chk_appointment_end CHECK (ends_at > scheduled_at)');

        Schema::table('patient_visits', function (Blueprint $table) {
            // A visit created by checking in an appointment points back to it (at most one visit each).
            $table->foreignId('appointment_id')->nullable()->unique()->after('patient_id')->constrained('appointments');
            $table->dateTime('cancelled_at')->nullable()->after('notes');
            $table->foreignId('cancelled_by')->nullable()->after('cancelled_at')->constrained('users');
            $table->string('cancellation_reason')->nullable()->after('cancelled_by');
        });
    }

    public function down(): void
    {
        Schema::table('patient_visits', function (Blueprint $table) {
            $table->dropConstrainedForeignId('appointment_id');
            $table->dropConstrainedForeignId('cancelled_by');
            $table->dropColumn(['cancelled_at', 'cancellation_reason']);
        });

        Schema::dropIfExists('appointments');
        Schema::dropIfExists('number_sequences');
    }
};

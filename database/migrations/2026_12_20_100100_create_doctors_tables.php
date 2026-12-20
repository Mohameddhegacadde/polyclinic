<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Doctor profile (one per user account) and weekly working schedule.
 * Name, email and phone stay on `users` and are not repeated here.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doctors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users');
            $table->string('license_number', 80)->nullable()->unique();
            $table->string('specialization', 120)->nullable();
            $table->decimal('consultation_fee', 12, 2)->default(0);
            $table->boolean('is_available')->default(true);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('doctor_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('doctor_id')->constrained('doctors');
            $table->unsignedTinyInteger('weekday')->comment('1=Monday ... 7=Sunday');
            $table->time('start_time');
            $table->time('end_time');
            $table->date('effective_from')->nullable();
            $table->date('effective_to')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['doctor_id', 'weekday']);
        });

        DB::statement('ALTER TABLE doctor_schedules ADD CONSTRAINT chk_schedule_weekday CHECK (weekday BETWEEN 1 AND 7)');
        DB::statement('ALTER TABLE doctor_schedules ADD CONSTRAINT chk_schedule_time CHECK (end_time > start_time)');
    }

    public function down(): void
    {
        Schema::dropIfExists('doctor_schedules');
        Schema::dropIfExists('doctors');
    }
};

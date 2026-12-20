<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Prescriptions belong to a consultation (patient and doctor are reached through it).
 * Dispensing is separate; one dispensing_items row per batch used.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('prescriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('consultation_id')->constrained('consultations');
            $table->string('prescription_number', 40)->unique();
            $table->dateTime('prescribed_at')->useCurrent();
            $table->string('status', 30)->default('draft'); // draft, pending, processing, partially_dispensed, dispensed, cancelled
            $table->text('instructions')->nullable();
            $table->dateTime('submitted_at')->nullable();
            $table->dateTime('cancelled_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users');
            $table->string('cancel_reason')->nullable();
            $table->timestamps();

            $table->index(['status', 'prescribed_at']);
        });

        Schema::create('prescription_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prescription_id')->constrained('prescriptions')->cascadeOnDelete();
            $table->foreignId('medicine_id')->constrained('medicines');
            $table->string('dose', 100)->nullable();
            $table->string('route', 60)->nullable();
            $table->string('frequency', 100)->nullable();
            $table->string('duration', 100)->nullable();
            $table->decimal('quantity_prescribed', 12, 3);
            $table->string('instructions')->nullable();
            $table->timestamps();
        });

        Schema::create('dispensings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prescription_id')->constrained('prescriptions');
            $table->string('dispensing_number', 40)->unique();
            $table->dateTime('dispensed_at')->useCurrent();
            $table->foreignId('dispensed_by')->constrained('users');
            $table->string('status', 20)->default('completed'); // completed, partially_completed, cancelled
            $table->unsignedBigInteger('invoice_id')->nullable()->unique(); // FK added with invoices
            $table->string('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('dispensing_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('dispensing_id')->constrained('dispensings')->cascadeOnDelete();
            $table->foreignId('prescription_item_id')->constrained('prescription_items');
            $table->foreignId('batch_id')->constrained('medicine_batches');
            $table->decimal('quantity_dispensed', 12, 3);
            $table->decimal('unit_price', 12, 2)->default(0);
            $table->decimal('line_total', 14, 2)->default(0);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE prescription_items ADD CONSTRAINT chk_rx_item_qty CHECK (quantity_prescribed > 0)');
        DB::statement('ALTER TABLE dispensing_items ADD CONSTRAINT chk_dispensed_qty CHECK (quantity_dispensed > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('dispensing_items');
        Schema::dropIfExists('dispensings');
        Schema::dropIfExists('prescription_items');
        Schema::dropIfExists('prescriptions');
    }
};

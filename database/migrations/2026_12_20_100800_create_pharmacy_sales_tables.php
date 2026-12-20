<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Walk-in / retail pharmacy sales (not tied to a visit or prescription).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pharmacy_sales', function (Blueprint $table) {
            $table->id();
            $table->string('sale_number', 40)->unique();
            $table->foreignId('patient_id')->nullable()->constrained('patients'); // NULL = unregistered customer
            $table->string('customer_name', 150)->nullable();
            $table->string('customer_phone', 30)->nullable();
            $table->dateTime('sale_at')->useCurrent();
            $table->string('status', 20)->default('draft'); // draft, completed, cancelled, refunded
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('discount_amount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->unsignedBigInteger('invoice_id')->nullable()->unique(); // FK added with invoices
            $table->foreignId('created_by')->constrained('users');
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['status', 'sale_at']);
        });

        Schema::create('pharmacy_sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained('pharmacy_sales')->cascadeOnDelete();
            $table->foreignId('medicine_id')->constrained('medicines');
            $table->foreignId('batch_id')->constrained('medicine_batches');
            $table->decimal('quantity', 12, 3);
            $table->decimal('unit_price', 12, 2);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE pharmacy_sale_items ADD CONSTRAINT chk_sale_item_qty CHECK (quantity > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('pharmacy_sale_items');
        Schema::dropIfExists('pharmacy_sales');
    }
};

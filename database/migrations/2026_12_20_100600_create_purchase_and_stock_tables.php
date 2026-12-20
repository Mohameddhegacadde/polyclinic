<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Purchasing, batch-level stock and the stock movement ledger.
 * medicine_batches.quantity_on_hand is the single source of truth for stock.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained('suppliers');
            $table->string('purchase_number', 40)->unique();
            $table->string('supplier_invoice_number', 80)->nullable();
            $table->dateTime('purchase_date')->useCurrent();
            $table->string('status', 20)->default('draft'); // draft, received, cancelled
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('discount_amount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->text('notes')->nullable();
            $table->dateTime('received_at')->nullable();
            $table->foreignId('received_by')->nullable()->constrained('users');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();

            $table->index(['status', 'purchase_date']);
        });

        Schema::create('purchase_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_id')->constrained('purchases')->cascadeOnDelete();
            $table->foreignId('medicine_id')->constrained('medicines');
            $table->string('batch_number', 80);
            $table->date('manufacture_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity', 12, 3);
            $table->decimal('unit_cost', 12, 2);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();

            $table->index('medicine_id');
        });

        Schema::create('medicine_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('medicine_id')->constrained('medicines');
            $table->foreignId('purchase_item_id')->nullable()->constrained('purchase_items');
            $table->string('batch_number', 80);
            $table->date('manufacture_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity_received', 12, 3)->default(0);
            $table->decimal('quantity_on_hand', 12, 3)->default(0);
            $table->decimal('unit_cost', 12, 2)->default(0);
            $table->timestamps();

            $table->unique(['medicine_id', 'batch_number']);
            $table->index(['medicine_id', 'expiry_date']); // FEFO lookup
            $table->index('expiry_date');
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('medicine_id')->constrained('medicines');
            $table->foreignId('batch_id')->nullable()->constrained('medicine_batches');
            $table->string('movement_type', 20); // opening, purchase_in, sale_out, dispense_out, return_in, adjustment_in, adjustment_out, expired_out
            $table->string('reference_type', 40)->nullable();
            $table->unsignedBigInteger('reference_id')->nullable();
            $table->decimal('quantity_in', 12, 3)->default(0);
            $table->decimal('quantity_out', 12, 3)->default(0);
            $table->decimal('unit_cost', 12, 2)->nullable();
            $table->dateTime('movement_at')->useCurrent();
            $table->foreignId('performed_by')->constrained('users');
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['medicine_id', 'movement_at']);
            $table->index(['reference_type', 'reference_id']);
        });

        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT chk_purchase_item_qty CHECK (quantity > 0 AND unit_cost >= 0)');
        DB::statement('ALTER TABLE medicine_batches ADD CONSTRAINT chk_batch_on_hand CHECK (quantity_on_hand >= 0)');
        DB::statement('ALTER TABLE stock_movements ADD CONSTRAINT chk_movement_qty CHECK (quantity_in >= 0 AND quantity_out >= 0 AND NOT (quantity_in > 0 AND quantity_out > 0))');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('medicine_batches');
        Schema::dropIfExists('purchase_items');
        Schema::dropIfExists('purchases');
    }
};

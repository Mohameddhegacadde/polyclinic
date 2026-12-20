<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Invoices (visit / prescription / pharmacy sale), payments and their allocation to invoices.
 * Amount paid and balance are calculated from payment_allocations, not stored.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('patient_id')->nullable()->constrained('patients');
            $table->foreignId('visit_id')->nullable()->constrained('patient_visits');
            $table->string('invoice_number', 40)->unique();
            $table->string('invoice_type', 20); // visit, prescription, pharmacy_sale, other
            $table->dateTime('issued_at')->useCurrent();
            $table->date('due_date')->nullable();
            $table->string('status', 20)->default('issued'); // draft, issued, partially_paid, paid, void, refunded
            $table->char('currency', 3)->default('USD');
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('discount_amount', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->string('notes')->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->dateTime('voided_at')->nullable();
            $table->foreignId('voided_by')->nullable()->constrained('users');
            $table->string('void_reason')->nullable();
            $table->timestamps();

            $table->index(['patient_id', 'issued_at']);
            $table->index(['status', 'issued_at']);
        });

        Schema::create('invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->string('item_type', 20); // consultation, medicine, procedure, registration, other
            $table->string('description');
            $table->foreignId('medicine_id')->nullable()->constrained('medicines');
            $table->decimal('quantity', 12, 3)->default(1);
            $table->decimal('unit_price', 12, 2);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->decimal('tax_amount', 12, 2)->default(0);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->string('receipt_number', 40)->unique();
            $table->dateTime('payment_date')->useCurrent();
            $table->decimal('amount', 14, 2);
            $table->string('payment_method', 20); // cash, card, mobile_money, bank_transfer, insurance, other
            $table->string('transaction_reference', 100)->nullable();
            $table->foreignId('received_by')->constrained('users');
            $table->string('status', 20)->default('completed'); // completed, reversed
            $table->string('notes')->nullable();
            $table->timestamps();

            $table->index(['status', 'payment_date']);
        });

        Schema::create('payment_allocations', function (Blueprint $table) {
            $table->foreignId('payment_id')->constrained('payments');
            $table->foreignId('invoice_id')->constrained('invoices');
            $table->decimal('allocated_amount', 14, 2);
            $table->timestamps();

            $table->primary(['payment_id', 'invoice_id']);
        });

        Schema::table('dispensings', function (Blueprint $table) {
            $table->foreign('invoice_id')->references('id')->on('invoices');
        });

        Schema::table('pharmacy_sales', function (Blueprint $table) {
            $table->foreign('invoice_id')->references('id')->on('invoices');
        });

        DB::statement('ALTER TABLE invoice_items ADD CONSTRAINT chk_invoice_item_qty CHECK (quantity > 0)');
        DB::statement('ALTER TABLE payments ADD CONSTRAINT chk_payment_amount CHECK (amount > 0)');
        DB::statement('ALTER TABLE payment_allocations ADD CONSTRAINT chk_allocation_amount CHECK (allocated_amount > 0)');
    }

    public function down(): void
    {
        Schema::table('pharmacy_sales', fn (Blueprint $table) => $table->dropForeign(['invoice_id']));
        Schema::table('dispensings', fn (Blueprint $table) => $table->dropForeign(['invoice_id']));
        Schema::dropIfExists('payment_allocations');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
    }
};

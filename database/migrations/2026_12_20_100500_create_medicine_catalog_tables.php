<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Medicine catalogue and suppliers.
 * Stock quantities are NOT stored here: available stock = SUM(medicine_batches.quantity_on_hand).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('medicine_categories', function (Blueprint $table) {
            $table->id();
            $table->string('category_name', 100)->unique();
            $table->string('description')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('medicine_units', function (Blueprint $table) {
            $table->id();
            $table->string('unit_name', 60)->unique();
            $table->string('abbreviation', 15)->unique();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('medicines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained('medicine_categories');
            $table->foreignId('unit_id')->constrained('medicine_units');
            $table->string('medicine_code', 50)->unique();
            $table->string('barcode', 80)->nullable()->unique();
            $table->string('generic_name', 160);
            $table->string('brand_name', 160)->nullable();
            $table->string('strength', 80)->nullable();
            $table->string('dosage_form', 60)->nullable();
            $table->decimal('reorder_level', 12, 3)->default(0);
            $table->decimal('default_sale_price', 12, 2)->default(0);
            $table->boolean('is_prescription_required')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index('generic_name');
            $table->index('brand_name');
        });

        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->string('supplier_name', 160);
            $table->string('contact_person', 120)->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('address')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index('supplier_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('suppliers');
        Schema::dropIfExists('medicines');
        Schema::dropIfExists('medicine_units');
        Schema::dropIfExists('medicine_categories');
    }
};

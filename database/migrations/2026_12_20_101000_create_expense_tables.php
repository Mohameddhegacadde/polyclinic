<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expense_categories', function (Blueprint $table) {
            $table->id();
            $table->string('category_name', 100)->unique();
            $table->string('description')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('expense_categories');
            $table->string('expense_number', 40)->unique();
            $table->dateTime('expense_date')->useCurrent();
            $table->string('description');
            $table->decimal('amount', 14, 2);
            $table->string('payment_method', 20)->default('cash');
            $table->foreignId('recorded_by')->constrained('users');
            $table->string('status', 20)->default('posted'); // posted, void
            $table->timestamps();

            $table->index(['status', 'expense_date']);
        });

        DB::statement('ALTER TABLE expenses ADD CONSTRAINT chk_expense_amount CHECK (amount > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
    }
};

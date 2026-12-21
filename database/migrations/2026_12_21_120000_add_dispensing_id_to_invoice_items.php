<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A visit invoice can bill several dispensings, so the link lives on the line (dispensings.invoice_id is 1:1). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoice_items', function (Blueprint $table) {
            $table->foreignId('dispensing_id')->nullable()->after('medicine_id')->constrained('dispensings');
        });
    }

    public function down(): void
    {
        Schema::table('invoice_items', fn (Blueprint $table) => $table->dropConstrainedForeignId('dispensing_id'));
    }
};

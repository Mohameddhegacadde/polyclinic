<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The clinic profile lives in the existing `organizations` table (single clinic).
 * Adds the two fields from the SQL design that the table did not have yet.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->string('legal_name', 180)->nullable()->after('name');
            $table->char('default_currency', 3)->default('USD')->after('country');
        });
    }

    public function down(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->dropColumn(['legal_name', 'default_currency']);
        });
    }
};

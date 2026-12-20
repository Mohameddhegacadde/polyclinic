<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Patients are registered with one full-name field (e.g. "Hodan Ali Warsame")
 * instead of first / middle / last. Existing names are copied before the old
 * columns are dropped.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('patients', function (Blueprint $table) {
            $table->string('full_name', 200)->nullable()->after('patient_number');
        });

        DB::statement("UPDATE patients SET full_name = TRIM(CONCAT_WS(' ', first_name, middle_name, last_name))");

        Schema::table('patients', function (Blueprint $table) {
            $table->string('full_name', 200)->nullable(false)->change();
            $table->dropIndex(['last_name', 'first_name']);
            $table->dropColumn(['first_name', 'middle_name', 'last_name']);
            $table->index('full_name');
        });
    }

    public function down(): void
    {
        Schema::table('patients', function (Blueprint $table) {
            $table->string('first_name', 80)->nullable()->after('patient_number');
            $table->string('middle_name', 80)->nullable()->after('first_name');
            $table->string('last_name', 80)->nullable()->after('middle_name');
        });

        // First word -> first name, last word -> last name, anything between -> middle name.
        DB::statement("UPDATE patients SET
            first_name = SUBSTRING_INDEX(full_name, ' ', 1),
            last_name = IF(LOCATE(' ', full_name) > 0, SUBSTRING_INDEX(full_name, ' ', -1), NULL),
            middle_name = NULLIF(TRIM(SUBSTRING(full_name,
                LENGTH(SUBSTRING_INDEX(full_name, ' ', 1)) + 2,
                GREATEST(LENGTH(full_name) - LENGTH(SUBSTRING_INDEX(full_name, ' ', 1)) - LENGTH(SUBSTRING_INDEX(full_name, ' ', -1)) - 2, 0))), '')");

        Schema::table('patients', function (Blueprint $table) {
            $table->string('first_name', 80)->nullable(false)->change();
            $table->dropIndex(['full_name']);
            $table->dropColumn('full_name');
            $table->index(['last_name', 'first_name']);
        });
    }
};

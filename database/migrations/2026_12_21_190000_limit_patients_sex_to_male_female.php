<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Gender is now Male or Female only. Rows saved as "other"/"unknown" keep no value
     * (NULL, shown as "—") so the change cannot fail; reception picks one on the next edit.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE patients MODIFY sex ENUM('male','female','other','unknown') NULL DEFAULT NULL");
        DB::table('patients')->whereIn('sex', ['other', 'unknown'])->update(['sex' => null]);
        DB::statement("ALTER TABLE patients MODIFY sex ENUM('male','female') NULL DEFAULT NULL");
    }

    public function down(): void
    {
        DB::table('patients')->whereNull('sex')->update(['sex' => 'unknown']);
        DB::statement("ALTER TABLE patients MODIFY sex ENUM('male','female','other','unknown') NOT NULL DEFAULT 'unknown'");
    }
};

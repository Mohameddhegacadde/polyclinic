<?php

use App\Enums\DosageForm;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** dosage_form was free text (varchar 60); restrict it to the DosageForm values. */
    public function up(): void
    {
        $values = DosageForm::values();

        // Any value outside the list (or blank) would break the ALTER: map it first.
        DB::table('medicines')->where('dosage_form', '')->update(['dosage_form' => null]);
        DB::table('medicines')->whereNotNull('dosage_form')->whereNotIn('dosage_form', $values)->update(['dosage_form' => DosageForm::OTHER->value]);

        $list = implode(',', array_map(fn ($v) => DB::getPdo()->quote($v), $values));
        DB::statement("ALTER TABLE medicines MODIFY dosage_form ENUM($list) NULL DEFAULT NULL");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE medicines MODIFY dosage_form VARCHAR(60) NULL DEFAULT NULL');
    }
};

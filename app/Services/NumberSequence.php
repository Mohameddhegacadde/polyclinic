<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Gap-free, collision-free document numbers (PT-000001, VS-20261220-0001 ...).
 * The sequence row stays locked until the caller's transaction commits, so call
 * this inside the same transaction that saves the document.
 */
class NumberSequence
{
    public static function next(string $prefix, ?string $scope = null, int $pad = 4): string
    {
        $key = $scope ? "{$prefix}-{$scope}" : $prefix;

        return DB::transaction(function () use ($key, $pad) {
            $now = now();
            DB::table('number_sequences')->insertOrIgnore([
                'key' => $key, 'last_value' => 0, 'created_at' => $now, 'updated_at' => $now,
            ]);

            $current = DB::table('number_sequences')->where('key', $key)->lockForUpdate()->value('last_value');
            $next = $current + 1;
            DB::table('number_sequences')->where('key', $key)->update(['last_value' => $next, 'updated_at' => $now]);

            return $key . '-' . str_pad((string) $next, $pad, '0', STR_PAD_LEFT);
        });
    }
}

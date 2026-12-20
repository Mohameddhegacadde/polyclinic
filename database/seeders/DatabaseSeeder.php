<?php

namespace Database\Seeders;

use App\Models\User;
// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            RolePermissionSeeder::class,
            SettingsSeeder::class,
            ClinicReferenceSeeder::class,
        ]);

        // Sample medicines so prescribing can be tried before the pharmacy catalogue exists.
        if (app()->environment('local')) {
            $this->call(DemoMedicineSeeder::class);
        }
    }
}

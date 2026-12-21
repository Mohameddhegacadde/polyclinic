<?php

namespace Database\Seeders;

use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\Doctor;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\App;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * Seeds every permission and the four operational roles.
 * Safe to run repeatedly (firstOrCreate / syncPermissions).
 */
class RolePermissionSeeder extends Seeder
{
    /** Permissions grouped by module. */
    public const PERMISSIONS = [
        'system' => [
            'view dashboard',
            'view users', 'create users', 'edit users', 'delete users',
            'view roles', 'create roles', 'edit roles', 'delete roles',
            'view organizations', 'edit organizations',
            'manage settings', 'view reports', 'view logs', 'view trash items',
        ],
        'reception' => [
            'view patients', 'create patients', 'edit patients', 'delete patients',
            'view visits', 'manage visits', 'assign doctors',
            'view appointments', 'manage appointments',
        ],
        'clinical' => [
            'view doctors', 'manage doctors',
            'view consultations', 'manage consultations',
            'view prescriptions', 'create prescriptions',
        ],
        'pharmacy' => [
            'dispense prescriptions',
            'view medicines', 'manage medicines',
            'manage suppliers', 'manage purchases',
            'view inventory', 'adjust stock',
            'manage pharmacy sales',
        ],
        'finance' => [
            'view invoices', 'manage invoices', 'record payments',
            'view expenses', 'manage expenses',
        ],
    ];

    public const ROLES = [
        'receptionist' => [
            'view dashboard',
            'view patients', 'create patients', 'edit patients',
            'view visits', 'manage visits', 'assign doctors',
            'view appointments', 'manage appointments',
            'view doctors',
            'view invoices', 'manage invoices', 'record payments',
        ],
        'doctor' => [
            'view dashboard',
            'view patients', 'view visits', 'view appointments',
            'view consultations', 'manage consultations',
            'view prescriptions', 'create prescriptions',
            'view medicines', 'view inventory',
        ],
        'pharmacist' => [
            'view dashboard',
            'view patients',
            'view prescriptions', 'dispense prescriptions',
            'view medicines', 'manage medicines',
            'manage suppliers', 'manage purchases',
            'view inventory', 'adjust stock',
            'manage pharmacy sales',
            'view invoices', 'record payments',
            'view reports',
        ],
    ];

    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (collect(self::PERMISSIONS)->flatten() as $name) {
            Permission::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
        }

        $admin = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);
        $admin->syncPermissions(Permission::all());

        foreach (self::ROLES as $roleName => $permissions) {
            Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web'])
                ->syncPermissions($permissions);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $adminUser = User::firstOrCreate(
            ['email' => 'admin@example.com'],
            ['name' => 'Admin User', 'password' => 'password', 'user_type' => UserType::ADMIN, 'status' => UserStatus::ACTIVE]
        );
        $adminUser->syncRoles(['admin']);

        // Demo staff accounts for local development only.
        if (App::environment('local')) {
            $staff = [
                ['Reception User', 'reception@example.com', 'receptionist'],
                ['Dr. Amina Hassan', 'doctor@example.com', 'doctor'],
                ['Pharmacy User', 'pharmacy@example.com', 'pharmacist'],
            ];

            foreach ($staff as [$name, $email, $role]) {
                $user = User::firstOrCreate(
                    ['email' => $email],
                    ['name' => $name, 'password' => 'password', 'user_type' => UserType::USER, 'status' => UserStatus::ACTIVE]
                );
                $user->syncRoles([$role]);

                if ($role === 'doctor') {
                    Doctor::firstOrCreate(
                        ['user_id' => $user->id],
                        ['specialization' => 'General Practitioner', 'consultation_fee' => 10]
                    );
                }
            }
        }
    }
}

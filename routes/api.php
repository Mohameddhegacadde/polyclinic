<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/ping', function () {
    return response()->json([
        'message' => 'API is working ✅',
        'time' => now(),
    ]);
});

// API Version 1 Routes
Route::prefix('v1')->group(function () {
    // Auth routes
    Route::prefix('auth')->group(base_path('routes/api/v1/auth.php'));

    // Settings routes
    Route::prefix('settings')->group(base_path('routes/api/v1/settings.php'));

    // Users routes
    Route::prefix('users')->group(base_path('routes/api/v1/users.php'));

    // Roles routes
    Route::prefix('roles')->group(base_path('routes/api/v1/roles.php'));

    // Logs routes
    Route::prefix('logs')->group(base_path('routes/api/v1/logs.php'));

    // Organizations routes
    Route::prefix('organizations')->group(base_path('routes/api/v1/organizations.php'));

    // Dashboard routes
    Route::prefix('dashboard')->group(base_path('routes/api/v1/dashboard.php'));

    // Reception
    Route::prefix('patients')->group(base_path('routes/api/v1/patients.php'));
    Route::prefix('visits')->group(base_path('routes/api/v1/visits.php'));
    Route::prefix('appointments')->group(base_path('routes/api/v1/appointments.php'));
    Route::prefix('doctors')->group(base_path('routes/api/v1/doctors.php'));

    // Clinical (consultations, prescriptions, diagnoses, medical history)
    Route::group([], base_path('routes/api/v1/clinical.php'));

    // Pharmacy (queue, dispensing, medicines, inventory)
    Route::group([], base_path('routes/api/v1/pharmacy.php'));

    // Finance (invoices, payments, expenses, reports)
    Route::group([], base_path('routes/api/v1/finance.php'));

    // Trash (restore / permanently delete soft-deleted records)
    Route::middleware(['auth:sanctum', 'permission:view trash items'])->prefix('trash')->group(function () {
        Route::get('/', [\App\Http\Controllers\Api\TrashController::class, 'summary']);
        Route::get('/{type}', [\App\Http\Controllers\Api\TrashController::class, 'records']);
        Route::post('/{type}/{id}/restore', [\App\Http\Controllers\Api\TrashController::class, 'restoreRecord'])->whereNumber('id');
        Route::delete('/{type}/{id}', [\App\Http\Controllers\Api\TrashController::class, 'forceRecord'])->whereNumber('id');
    });

    // (Profile routes are defined once, in routes/api/v1/auth.php.)
});

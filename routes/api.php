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

    // (Profile routes are defined once, in routes/api/v1/auth.php.)
});

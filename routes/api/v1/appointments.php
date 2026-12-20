<?php

use App\Http\Controllers\Api\AppointmentController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/', [AppointmentController::class, 'index'])->middleware('permission:view appointments');
    Route::get('/doctor-day', [AppointmentController::class, 'doctorDay'])->middleware('permission:view appointments');
    Route::post('/', [AppointmentController::class, 'store'])->middleware('permission:manage appointments');
    Route::get('/{id}', [AppointmentController::class, 'show'])->middleware('permission:view appointments')->whereNumber('id');
    Route::patch('/{id}', [AppointmentController::class, 'update'])->middleware('permission:manage appointments')->whereNumber('id');
    Route::post('/{id}/confirm', [AppointmentController::class, 'confirm'])->middleware('permission:manage appointments')->whereNumber('id');
    Route::post('/{id}/cancel', [AppointmentController::class, 'cancel'])->middleware('permission:manage appointments')->whereNumber('id');
    Route::post('/{id}/no-show', [AppointmentController::class, 'noShow'])->middleware('permission:manage appointments')->whereNumber('id');
    // Check-in opens a visit, so it also needs the visit permission.
    Route::post('/{id}/check-in', [AppointmentController::class, 'checkIn'])->middleware(['permission:manage appointments', 'permission:manage visits'])->whereNumber('id');
});

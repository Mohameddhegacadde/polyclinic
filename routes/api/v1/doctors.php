<?php

use App\Http\Controllers\Api\DoctorController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/options', [DoctorController::class, 'options'])->middleware('permission:view doctors|assign doctors|view visits|view appointments');
    Route::get('/', [DoctorController::class, 'index'])->middleware('permission:view doctors');
    Route::get('/candidates', [DoctorController::class, 'candidates'])->middleware('permission:manage doctors');
    Route::post('/', [DoctorController::class, 'store'])->middleware('permission:manage doctors');
    Route::patch('/{id}', [DoctorController::class, 'update'])->middleware('permission:manage doctors')->whereNumber('id');
    Route::put('/{id}/schedules', [DoctorController::class, 'syncSchedules'])->middleware('permission:manage doctors')->whereNumber('id');
});

<?php

use App\Http\Controllers\Api\PatientController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/', [PatientController::class, 'index'])->middleware('permission:view patients');
    Route::get('/lookup', [PatientController::class, 'lookup'])->middleware('permission:view patients');
    Route::post('/', [PatientController::class, 'store'])->middleware('permission:create patients');
    Route::get('/{id}', [PatientController::class, 'show'])->middleware('permission:view patients')->whereNumber('id');
    Route::patch('/{id}', [PatientController::class, 'update'])->middleware('permission:edit patients')->whereNumber('id');
    Route::delete('/{id}', [PatientController::class, 'destroy'])->middleware('permission:delete patients')->whereNumber('id');
});

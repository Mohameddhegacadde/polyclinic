<?php

use App\Http\Controllers\Api\PatientVisitController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/', [PatientVisitController::class, 'index'])->middleware('permission:view visits');
    Route::get('/queue', [PatientVisitController::class, 'queue'])->middleware('permission:view visits');
    Route::post('/', [PatientVisitController::class, 'store'])->middleware('permission:manage visits');
    Route::get('/{id}', [PatientVisitController::class, 'show'])->middleware('permission:view visits')->whereNumber('id');
    Route::post('/{id}/assign', [PatientVisitController::class, 'assignDoctor'])->middleware('permission:assign doctors')->whereNumber('id');
    Route::post('/{id}/vitals', [PatientVisitController::class, 'recordVitals'])->middleware('permission:manage visits')->whereNumber('id');
    Route::post('/{id}/cancel', [PatientVisitController::class, 'cancel'])->middleware('permission:manage visits')->whereNumber('id');
});

<?php

use App\Http\Controllers\Api\ConsultationController;
use App\Http\Controllers\Api\DiagnosisController;
use App\Http\Controllers\Api\MedicineController;
use App\Http\Controllers\Api\PatientHistoryController;
use App\Http\Controllers\Api\PrescriptionController;
use Illuminate\Support\Facades\Route;

/*
| Clinical routes. Write actions on a consultation are further limited (in the
| controller) to the doctor who owns it.
*/
Route::middleware('auth:sanctum')->group(function () {
    Route::prefix('consultations')->group(function () {
        Route::get('/', [ConsultationController::class, 'index'])->middleware('permission:view consultations');
        Route::get('/my-queue', [ConsultationController::class, 'myQueue'])->middleware('permission:manage consultations');
        Route::post('/start/{visitId}', [ConsultationController::class, 'start'])->middleware('permission:manage consultations')->whereNumber('visitId');
        Route::get('/{id}', [ConsultationController::class, 'details'])->middleware('permission:view consultations')->whereNumber('id');
        Route::patch('/{id}', [ConsultationController::class, 'update'])->middleware('permission:manage consultations')->whereNumber('id');
        Route::post('/{id}/complete', [ConsultationController::class, 'complete'])->middleware('permission:manage consultations')->whereNumber('id');

        Route::post('/{id}/diagnoses', [ConsultationController::class, 'addDiagnosis'])->middleware('permission:manage consultations')->whereNumber('id');
        Route::post('/{id}/diagnoses/{diagnosisId}/primary', [ConsultationController::class, 'setPrimaryDiagnosis'])->middleware('permission:manage consultations')->whereNumber(['id', 'diagnosisId']);
        Route::delete('/{id}/diagnoses/{diagnosisId}', [ConsultationController::class, 'removeDiagnosis'])->middleware('permission:manage consultations')->whereNumber(['id', 'diagnosisId']);

        Route::post('/{id}/items', [ConsultationController::class, 'addItem'])->middleware('permission:create prescriptions')->whereNumber('id');
        Route::patch('/{id}/items/{itemId}', [ConsultationController::class, 'updateItem'])->middleware('permission:create prescriptions')->whereNumber(['id', 'itemId']);
        Route::delete('/{id}/items/{itemId}', [ConsultationController::class, 'removeItem'])->middleware('permission:create prescriptions')->whereNumber(['id', 'itemId']);
    });

    Route::prefix('prescriptions')->group(function () {
        Route::get('/', [PrescriptionController::class, 'index'])->middleware('permission:view prescriptions');
        Route::get('/{id}', [PrescriptionController::class, 'show'])->middleware('permission:view prescriptions')->whereNumber('id');
        Route::post('/{id}/cancel', [PrescriptionController::class, 'cancel'])->middleware('permission:create prescriptions')->whereNumber('id');
    });

    Route::get('/diagnoses/lookup', [DiagnosisController::class, 'lookup'])->middleware('permission:view consultations|manage consultations|edit patients');
    Route::post('/diagnoses', [DiagnosisController::class, 'store'])->middleware('permission:manage consultations');

    Route::get('/medicines/lookup', [MedicineController::class, 'lookup'])->middleware('permission:create prescriptions|view medicines|edit patients');

    // Medical history on the patient (allergies are a safety warning: visible with the patient).
    Route::prefix('patients/{patientId}/history')->whereNumber('patientId')->group(function () {
        Route::get('/', [PatientHistoryController::class, 'summary'])->middleware('permission:view patients|view consultations');
        Route::post('/allergies', [PatientHistoryController::class, 'storeAllergy'])->middleware('permission:edit patients|manage consultations');
        Route::patch('/allergies/{id}', [PatientHistoryController::class, 'updateAllergy'])->middleware('permission:edit patients|manage consultations')->whereNumber('id');
        Route::post('/conditions', [PatientHistoryController::class, 'storeCondition'])->middleware('permission:edit patients|manage consultations');
        Route::patch('/conditions/{id}', [PatientHistoryController::class, 'updateCondition'])->middleware('permission:edit patients|manage consultations')->whereNumber('id');
    });
});

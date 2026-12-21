<?php

use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\MedicineController;
use App\Http\Controllers\Api\PharmacyController;
use App\Http\Controllers\Api\PharmacySaleController;
use App\Http\Controllers\Api\PurchaseController;
use App\Http\Controllers\Api\SupplierController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    // Prescription queue and dispensing
    Route::prefix('pharmacy')->group(function () {
        Route::get('/queue', [PharmacyController::class, 'queue'])->middleware('permission:dispense prescriptions');
        Route::get('/prescriptions/{id}', [PharmacyController::class, 'show'])->middleware('permission:dispense prescriptions')->whereNumber('id');
        Route::post('/prescriptions/{id}/dispense', [PharmacyController::class, 'dispense'])->middleware('permission:dispense prescriptions')->whereNumber('id');
    });

    // Medicine catalogue (lookup stays in clinical.php)
    Route::prefix('medicines')->group(function () {
        Route::get('/', [MedicineController::class, 'index'])->middleware('permission:view medicines');
        Route::get('/categories', [MedicineController::class, 'categories'])->middleware('permission:view medicines|manage medicines');
        Route::post('/categories', [MedicineController::class, 'storeCategory'])->middleware('permission:manage medicines');
        Route::get('/units', [MedicineController::class, 'units'])->middleware('permission:view medicines|manage medicines');
        Route::post('/units', [MedicineController::class, 'storeUnit'])->middleware('permission:manage medicines');
        Route::patch('/categories/{id}', [MedicineController::class, 'updateCategory'])->middleware('permission:manage medicines')->whereNumber('id');
        Route::delete('/categories/{id}', [MedicineController::class, 'destroyCategory'])->middleware('permission:manage medicines')->whereNumber('id');
        Route::patch('/units/{id}', [MedicineController::class, 'updateUnit'])->middleware('permission:manage medicines')->whereNumber('id');
        Route::delete('/units/{id}', [MedicineController::class, 'destroyUnit'])->middleware('permission:manage medicines')->whereNumber('id');
        Route::post('/', [MedicineController::class, 'store'])->middleware('permission:manage medicines');
        Route::get('/{id}', [MedicineController::class, 'show'])->middleware('permission:view medicines')->whereNumber('id');
        Route::patch('/{id}', [MedicineController::class, 'update'])->middleware('permission:manage medicines')->whereNumber('id');
        Route::delete('/{id}', [MedicineController::class, 'destroy'])->middleware('permission:manage medicines')->whereNumber('id');
    });

    // Inventory
    Route::prefix('inventory')->group(function () {
        Route::get('/summary', [InventoryController::class, 'summary'])->middleware('permission:view inventory');
        Route::get('/batches', [InventoryController::class, 'batches'])->middleware('permission:view inventory');
        Route::get('/movements', [InventoryController::class, 'movements'])->middleware('permission:view inventory');
        Route::post('/receive', [InventoryController::class, 'receive'])->middleware('permission:manage purchases');
        Route::post('/batches/{id}/adjust', [InventoryController::class, 'adjust'])->middleware('permission:adjust stock')->whereNumber('id');
    });

    // Suppliers
    Route::prefix('suppliers')->middleware('permission:manage suppliers|manage purchases')->group(function () {
        Route::get('/', [SupplierController::class, 'index']);
        Route::get('/options', [SupplierController::class, 'options']);
        Route::post('/', [SupplierController::class, 'store'])->middleware('permission:manage suppliers');
        Route::patch('/{id}', [SupplierController::class, 'update'])->middleware('permission:manage suppliers')->whereNumber('id');
        Route::delete('/{id}', [SupplierController::class, 'destroy'])->middleware('permission:manage suppliers')->whereNumber('id');
    });

    // Purchases (stock changes only on receive)
    Route::prefix('purchases')->middleware('permission:manage purchases')->group(function () {
        Route::get('/', [PurchaseController::class, 'index']);
        Route::post('/', [PurchaseController::class, 'store']);
        Route::get('/{id}', [PurchaseController::class, 'show'])->whereNumber('id');
        Route::patch('/{id}', [PurchaseController::class, 'update'])->whereNumber('id');
        Route::post('/{id}/receive', [PurchaseController::class, 'receive'])->whereNumber('id');
        Route::post('/{id}/cancel', [PurchaseController::class, 'cancel'])->whereNumber('id');
    });

    // Walk-in sales
    Route::prefix('pharmacy-sales')->middleware('permission:manage pharmacy sales')->group(function () {
        Route::get('/', [PharmacySaleController::class, 'index']);
        Route::post('/', [PharmacySaleController::class, 'store']);
        Route::get('/{id}', [PharmacySaleController::class, 'show'])->whereNumber('id');
        Route::post('/{id}/cancel', [PharmacySaleController::class, 'cancel'])->whereNumber('id');
    });
});

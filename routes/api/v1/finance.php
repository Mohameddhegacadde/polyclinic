<?php

use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\FinanceReportController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\PaymentController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::prefix('invoices')->group(function () {
        Route::get('/', [InvoiceController::class, 'index'])->middleware('permission:view invoices');
        Route::get('/billable-visits', [InvoiceController::class, 'billableVisits'])->middleware('permission:manage invoices');
        Route::get('/visit-draft/{visit}', [InvoiceController::class, 'visitDraft'])->middleware('permission:manage invoices')->whereNumber('visit');
        Route::post('/', [InvoiceController::class, 'store'])->middleware('permission:manage invoices');
        Route::get('/{id}', [InvoiceController::class, 'show'])->middleware('permission:view invoices')->whereNumber('id');
        Route::post('/{id}/payments', [InvoiceController::class, 'pay'])->middleware('permission:record payments')->whereNumber('id');
        Route::post('/{id}/void', [InvoiceController::class, 'void'])->middleware('permission:manage invoices')->whereNumber('id');
    });

    Route::prefix('payments')->group(function () {
        Route::get('/', [PaymentController::class, 'index'])->middleware('permission:record payments|view invoices');
        Route::post('/{id}/reverse', [PaymentController::class, 'reverse'])->middleware('permission:manage invoices')->whereNumber('id');
    });

    Route::prefix('expenses')->group(function () {
        Route::get('/', [ExpenseController::class, 'index'])->middleware('permission:view expenses');
        Route::post('/', [ExpenseController::class, 'store'])->middleware('permission:manage expenses');
        Route::get('/categories', [ExpenseController::class, 'categories'])->middleware('permission:view expenses');
        Route::post('/categories', [ExpenseController::class, 'storeCategory'])->middleware('permission:manage expenses');
        Route::patch('/categories/{id}', [ExpenseController::class, 'updateCategory'])->middleware('permission:manage expenses')->whereNumber('id');
        Route::delete('/categories/{id}', [ExpenseController::class, 'destroyCategory'])->middleware('permission:manage expenses')->whereNumber('id');
        Route::patch('/{id}', [ExpenseController::class, 'update'])->middleware('permission:manage expenses')->whereNumber('id');
        Route::post('/{id}/void', [ExpenseController::class, 'void'])->middleware('permission:manage expenses')->whereNumber('id');
    });

    Route::get('/finance/summary', [FinanceReportController::class, 'summary'])->middleware('permission:view reports');
});

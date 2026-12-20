<?php

use App\Http\Controllers\Api\LogController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Logs API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register logs API routes for your application.
| These routes are loaded by the RouteServiceProvider within a group which
| is assigned the "api" middleware group and requires authentication.
|
*/

// All log routes require authentication
Route::middleware(['auth:sanctum', 'permission:view logs'])->group(function () {
    Route::get('/', [LogController::class, 'index']);
    Route::get('/types', [LogController::class, 'getLogTypes']);
    Route::get('/auth', [LogController::class, 'getAuthLogs']);
    Route::get('/users', [LogController::class, 'getUserLogs']);
    Route::get('/content', [LogController::class, 'getContentLogs']);
    Route::get('/stats', [LogController::class, 'getLogStats']);
    Route::get('/{id}', [LogController::class, 'show'])->whereNumber('id');
});

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DashboardService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    use ApiResponseTrait;

    public function __construct(private DashboardService $dashboard)
    {
    }

    public function index(Request $request)
    {
        return $this->successResponse($this->dashboard->forUser($request->user()), 'Dashboard loaded');
    }
}

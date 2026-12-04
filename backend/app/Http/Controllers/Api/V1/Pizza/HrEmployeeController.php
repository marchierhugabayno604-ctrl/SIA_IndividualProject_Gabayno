<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Services\HrEmployeeService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use RuntimeException;

class HrEmployeeController extends Controller
{
    public function __construct(private HrEmployeeService $service) {}

    public function index(): JsonResponse
    {
        try {
            $result = $this->service->fetchEmployees();

            return response()->json([
                'status'    => 'success',
                'count'     => $result['count'],
                'synced_at' => $result['synced_at'],
                'data'      => $result['data'],
            ]);
        } catch (RuntimeException $e) {
            return response()->json([
                'status'  => 'error',
                'message' => $e->getMessage(),
                'data'    => [],
            ], 502);
        }
    }
}

<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\DailySaleLog;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DailySaleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = DailySaleLog::with('recordedBy')
            ->orderByDesc('sale_date')
            ->orderByDesc('id');

        if ($from = $request->get('date_from')) {
            $query->whereDate('sale_date', '>=', $from);
        }
        if ($to = $request->get('date_to')) {
            $query->whereDate('sale_date', '<=', $to);
        }

        $records = $query->paginate(20)->through(fn (DailySaleLog $log) => $this->format($log));

        $today = Carbon::today();
        $todayRows = DailySaleLog::whereDate('sale_date', $today)->get();
        $weekRows  = DailySaleLog::whereDate('sale_date', '>=', $today->copy()->subDays(6))->get();
        $monthRows = DailySaleLog::whereDate('sale_date', '>=', $today->copy()->subDays(29))->get();

        return response()->json([
            'data'    => $records->items(),
            'meta'    => [
                'current_page' => $records->currentPage(),
                'last_page'    => $records->lastPage(),
                'total'        => $records->total(),
            ],
            'summary' => [
                'today_total'        => (float) $todayRows->sum('total_sales'),
                'today_cash'         => (float) $todayRows->sum('cash_sales'),
                'today_ewallet'      => (float) $todayRows->sum('ewallet_sales'),
                'today_transactions' => (int) $todayRows->sum('transaction_count'),
                'today_pizzas'       => (int) $todayRows->sum('pizzas_sold'),
                'week_total'         => (float) $weekRows->sum('total_sales'),
                'month_total'        => (float) $monthRows->sum('total_sales'),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'sale_date'         => 'required|date',
            'cash_sales'        => 'required|numeric|min:0',
            'ewallet_sales'     => 'required|numeric|min:0',
            'transaction_count' => 'required|integer|min:0',
            'pizzas_sold'       => 'nullable|integer|min:0',
            'hr_employee_id'    => 'nullable|integer|min:1',
            'staff_on_duty'     => 'nullable|string|max:255',
            'notes'             => 'nullable|string|max:1000',
        ]);

        $cash    = (float) $data['cash_sales'];
        $ewallet = (float) $data['ewallet_sales'];

        $log = DailySaleLog::create([
            'sale_date'         => $data['sale_date'],
            'cash_sales'        => $cash,
            'ewallet_sales'     => $ewallet,
            'total_sales'       => round($cash + $ewallet, 2),
            'transaction_count' => (int) $data['transaction_count'],
            'pizzas_sold'       => (int) ($data['pizzas_sold'] ?? 0),
            'recorded_by'       => $request->user()->id,
            'hr_employee_id'    => $data['hr_employee_id'] ?? null,
            'staff_on_duty'     => !empty($data['staff_on_duty']) ? trim($data['staff_on_duty']) : null,
            'notes'             => $data['notes'] ?? null,
        ]);

        $log->load('recordedBy');

        return response()->json(['data' => $this->format($log)], 201);
    }

    public function destroy(int $id): JsonResponse
    {
        $log = DailySaleLog::findOrFail($id);
        $log->delete();

        return response()->json(['message' => 'Daily sales record deleted.']);
    }

    private function format(DailySaleLog $log): array
    {
        return [
            'id'                => $log->id,
            'sale_date'         => $log->sale_date?->format('Y-m-d'),
            'cash_sales'        => (float) $log->cash_sales,
            'ewallet_sales'     => (float) $log->ewallet_sales,
            'total_sales'       => (float) $log->total_sales,
            'transaction_count' => (int) $log->transaction_count,
            'pizzas_sold'       => (int) $log->pizzas_sold,
            'recorded_by'       => $log->recordedBy?->name,
            'hr_employee_id'    => $log->hr_employee_id,
            'staff_on_duty'     => $log->staff_on_duty,
            'notes'             => $log->notes,
            'created_at'        => $log->created_at?->toISOString(),
        ];
    }
}

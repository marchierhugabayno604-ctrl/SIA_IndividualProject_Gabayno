<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Services\PurchaseRequestService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PurchaseRequestController extends Controller
{
    public function __construct(private PurchaseRequestService $service) {}

    public function index(Request $request): JsonResponse
    {
        $query = PurchaseRequest::with(['requestedBy', 'approvedBy', 'supplier', 'items.ingredient'])
            ->orderByDesc('created_at');

        if ($status = $request->get('status')) {
            $query->where('status', $status);
        }

        $requests = $query->paginate(20)->through(fn($pr) => $this->format($pr));
        return response()->json($requests);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'supplier_id'                 => 'nullable|exists:suppliers,id',
            'notes'                       => 'nullable|string',
            'items'                       => 'required|array|min:1',
            'items.*.ingredient_id'       => 'required|exists:ingredients,id',
            'items.*.quantity_requested'  => 'required|numeric|min:0.01',
            'items.*.notes'               => 'nullable|string',
        ]);

        $data['requested_by'] = $request->user()->id;
        $pr = $this->service->createRequest($data);

        return response()->json(['data' => $this->format($pr)], 201);
    }

    public function approve(Request $request, int $id): JsonResponse
    {
        $pr = $this->service->approveRequest($id, $request->user()->id);
        return response()->json(['data' => $this->format($pr)]);
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        $pr = $this->service->rejectRequest($id, $request->user()->id);
        return response()->json(['data' => $this->format($pr)]);
    }

    public function fulfill(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'items'                     => 'nullable|array',
            'items.*.ingredient_id'     => 'required|exists:ingredients,id',
            'items.*.quantity_received' => 'required|numeric|min:0',
            'items.*.batch_number'      => 'nullable|string|max:100',
            'items.*.expiration_date'   => 'nullable|date',
            'items.*.notes'             => 'nullable|string|max:500',
        ]);

        $pr = $this->service->fulfillRequest($id, $request->user()->id, $data['items'] ?? []);

        return response()->json([
            'message' => 'Delivery received, stock updated, and purchase request marked as fulfilled.',
            'data'    => $this->format($pr),
        ]);
    }

    private function format(PurchaseRequest $pr): array
    {
        return [
            'id'             => $pr->id,
            'request_number' => $pr->request_number,
            'status'         => $pr->status->value,
            'notes'          => $pr->notes,
            'requested_by'   => $pr->requestedBy?->name,
            'approved_by'    => $pr->approvedBy?->name,
            'supplier_id'    => $pr->supplier_id,
            'supplier_name'  => $pr->supplier?->name,
            'approved_at'    => $pr->approved_at?->toISOString(),
            'created_at'     => $pr->created_at?->toISOString(),
            'items'          => $pr->items->map(fn($item) => [
                'id'                 => $item->id,
                'ingredient_id'      => $item->ingredient_id,
                'ingredient_name'    => $item->ingredient?->name,
                'unit'               => $item->ingredient?->unit,
                'quantity_requested' => (float) $item->quantity_requested,
                'notes'              => $item->notes,
            ])->toArray(),
        ];
    }
}

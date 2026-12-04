<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Enums\PurchaseRequestStatus;
use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Models\PurchaseRequestItem;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseRequestService
{
    public function __construct(private StockInService $stockInService) {}

    public function createRequest(array $data): PurchaseRequest
    {
        return DB::transaction(function () use ($data) {
            $number = $this->generateRequestNumber();

            $pr = PurchaseRequest::create([
                'request_number' => $number,
                'requested_by'   => $data['requested_by'],
                'supplier_id'    => $data['supplier_id'] ?? null,
                'status'         => PurchaseRequestStatus::Pending,
                'notes'          => $data['notes'] ?? null,
            ]);

            foreach ($data['items'] as $item) {
                PurchaseRequestItem::create([
                    'purchase_request_id' => $pr->id,
                    'ingredient_id'       => $item['ingredient_id'],
                    'quantity_requested'  => $item['quantity_requested'],
                    'notes'               => $item['notes'] ?? null,
                ]);
            }

            return $pr->load(['items.ingredient', 'requestedBy', 'supplier']);
        });
    }

    public function approveRequest(int $id, int $adminId): PurchaseRequest
    {
        $pr = PurchaseRequest::findOrFail($id);
        if ($pr->status !== PurchaseRequestStatus::Pending) {
            throw ValidationException::withMessages([
                'status' => ['Only pending purchase requests can be approved.'],
            ]);
        }

        $pr->update([
            'status'      => PurchaseRequestStatus::Approved,
            'approved_by' => $adminId,
            'approved_at' => Carbon::now(),
        ]);
        return $pr->fresh(['items.ingredient', 'requestedBy', 'approvedBy', 'supplier']);
    }

    public function rejectRequest(int $id, int $adminId): PurchaseRequest
    {
        $pr = PurchaseRequest::findOrFail($id);
        if ($pr->status !== PurchaseRequestStatus::Pending) {
            throw ValidationException::withMessages([
                'status' => ['Only pending purchase requests can be rejected.'],
            ]);
        }

        $pr->update([
            'status'      => PurchaseRequestStatus::Rejected,
            'approved_by' => $adminId,
            'approved_at' => Carbon::now(),
        ]);
        return $pr->fresh(['items.ingredient', 'requestedBy', 'approvedBy', 'supplier']);
    }

    /**
     * Receive an approved purchase request delivery:
     * records Stock-In + IngredientBatch for each item and marks the PR as Fulfilled.
     */
    public function fulfillRequest(int $id, int $userId, array $receivedItems = []): PurchaseRequest
    {
        return DB::transaction(function () use ($id, $userId, $receivedItems) {
            $pr = PurchaseRequest::with(['items.ingredient', 'supplier'])
                ->lockForUpdate()
                ->findOrFail($id);

            if ($pr->status !== PurchaseRequestStatus::Approved) {
                throw ValidationException::withMessages([
                    'status' => ['Only approved purchase requests can be received and fulfilled.'],
                ]);
            }

            $overrides = collect($receivedItems)->keyBy('ingredient_id');

            foreach ($pr->items as $item) {
                $override = $overrides->get($item->ingredient_id, []);
                $qty      = isset($override['quantity_received'])
                    ? (float) $override['quantity_received']
                    : (float) $item->quantity_requested;

                if ($qty <= 0) {
                    continue;
                }

                $this->stockInService->recordStockIn([
                    'ingredient_id'   => $item->ingredient_id,
                    'supplier_id'     => $pr->supplier_id,
                    'received_by'     => $userId,
                    'quantity'        => $qty,
                    'expiration_date' => $override['expiration_date'] ?? null,
                    'batch_number'    => $override['batch_number'] ?? ($pr->request_number . '-I' . $item->ingredient_id),
                    'notes'           => trim("Received from {$pr->request_number}" . (!empty($override['notes']) ? " — {$override['notes']}" : '')),
                ]);
            }

            $pr->update([
                'status' => PurchaseRequestStatus::Fulfilled,
            ]);

            return $pr->fresh(['items.ingredient', 'requestedBy', 'approvedBy', 'supplier']);
        });
    }

    private function generateRequestNumber(): string
    {
        $date  = Carbon::now()->format('Ymd');
        $count = PurchaseRequest::whereDate('created_at', Carbon::today())->count() + 1;
        return sprintf('PR-%s-%03d', $date, $count);
    }
}

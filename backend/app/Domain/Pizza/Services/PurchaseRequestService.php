<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Enums\PurchaseRequestStatus;
use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Models\PurchaseRequestItem;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class PurchaseRequestService
{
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
        $pr->update([
            'status'      => PurchaseRequestStatus::Rejected,
            'approved_by' => $adminId,
            'approved_at' => Carbon::now(),
        ]);
        return $pr->fresh(['items.ingredient', 'requestedBy', 'approvedBy', 'supplier']);
    }

    private function generateRequestNumber(): string
    {
        $date  = Carbon::now()->format('Ymd');
        $count = PurchaseRequest::whereDate('created_at', Carbon::today())->count() + 1;
        return sprintf('PR-%s-%03d', $date, $count);
    }
}

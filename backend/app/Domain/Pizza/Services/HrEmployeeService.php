<?php

namespace App\Domain\Pizza\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class HrEmployeeService
{
    /**
     * Fetch the live employee list from the external HR system API
     * and normalize it to safe fields for staff/cashier-on-duty dropdowns.
     *
     * @return array{data: array<int, array<string, mixed>>, count: int, synced_at: string, source_url: string}
     */
    public function fetchEmployees(): array
    {
        $url     = (string) config('services.hr_api.url', 'http://18.219.244.186/api/employees');
        $timeout = (int) config('services.hr_api.timeout', 8);

        try {
            $response = Http::acceptJson()
                ->connectTimeout(min(4, max(1, $timeout)))
                ->timeout($timeout)
                ->get($url);
        } catch (ConnectionException $e) {
            Log::warning('Failed to connect to HR Employee API.', [
                'url'   => $url,
                'error' => $e->getMessage(),
            ]);

            throw new RuntimeException('Unable to reach the HR system right now. Please try again shortly.');
        }

        if (!$response->successful()) {
            Log::warning('HR Employee API returned an error response.', [
                'url'    => $url,
                'status' => $response->status(),
            ]);

            throw new RuntimeException("Failed to fetch HR employee data (HTTP {$response->status()}).");
        }

        $payload = $response->json();
        $rawList = is_array($payload) && isset($payload['data']) && is_array($payload['data'])
            ? $payload['data']
            : (is_array($payload) && array_is_list($payload) ? $payload : []);

        $employees = [];
        foreach ($rawList as $item) {
            if (!is_array($item)) {
                continue;
            }

            // Skip soft-deleted or explicitly inactive HR employee records.
            if (!empty($item['deleted_at'])) {
                continue;
            }
            if (array_key_exists('is_active', $item) && !$item['is_active']) {
                continue;
            }
            if (array_key_exists('status', $item) && $item['status'] === 0) {
                continue;
            }

            $firstname = trim((string) ($item['firstname'] ?? $item['first_name'] ?? ''));
            $lastname  = trim((string) ($item['lastname'] ?? $item['last_name'] ?? ''));
            $fullName  = trim("{$firstname} {$lastname}");
            if ($fullName === '') {
                $fullName = trim((string) ($item['name'] ?? ''));
            }
            if ($fullName === '' || !isset($item['id'])) {
                continue;
            }

            $employees[] = [
                'id'                => (int) $item['id'],
                'firstname'         => $firstname,
                'lastname'          => $lastname,
                'full_name'         => $fullName,
                'designation'       => isset($item['designation']) ? (string) $item['designation'] : null,
                'official_email'    => isset($item['official_email']) ? (string) $item['official_email'] : null,
                'contact_no'        => isset($item['contact_no']) ? (string) $item['contact_no'] : null,
                'branch_id'         => isset($item['branch_id']) ? (string) $item['branch_id'] : null,
                'employment_status' => isset($item['employment_status']) ? (string) $item['employment_status'] : null,
                'is_active'         => true,
            ];
        }

        return [
            'data'       => $employees,
            'count'      => count($employees),
            'synced_at'  => now()->toISOString(),
            'source_url' => $url,
        ];
    }
}

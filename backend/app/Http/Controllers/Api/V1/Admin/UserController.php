<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Domain\Crm\Models\Employee;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Role;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::with(['roles', 'employee.branch']);

        if ($search = trim((string) $request->get('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($role = $request->get('role')) {
            if (in_array($role, ['admin', 'employee'], true)) {
                $query->role($role);
            }
        }

        if ($status = $request->get('status')) {
            if ($status === 'active') {
                $query->where('is_active', true);
            } elseif ($status === 'inactive') {
                $query->where('is_active', false);
            }
        }

        $users = $query
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get()
            ->map(fn (User $u) => $this->format($u));

        $allUsers = User::with('roles')->get();

        return response()->json([
            'data' => $users,
            'summary' => [
                'total'     => $allUsers->count(),
                'admins'    => $allUsers->filter(fn (User $u) => $u->hasRole('admin'))->count(),
                'employees' => $allUsers->filter(fn (User $u) => $u->hasRole('employee'))->count(),
                'active'    => $allUsers->where('is_active', true)->count(),
                'inactive'  => $allUsers->where('is_active', false)->count(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name'      => ['required', 'string', 'max:255'],
            'email'     => ['required', 'email', 'max:255', 'unique:users,email'],
            'password'  => ['required', 'string', 'min:8'],
            'role'      => ['required', Rule::in(['admin', 'employee'])],
            'is_active' => ['sometimes', 'boolean'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);

        Role::firstOrCreate(['name' => $data['role'], 'guard_name' => 'web']);

        $user = User::create([
            'name'      => $data['name'],
            'email'     => $data['email'],
            'password'  => Hash::make($data['password']),
            'is_active' => $data['is_active'] ?? true,
        ]);

        $user->syncRoles([$data['role']]);

        if (! empty($data['branch_id'])) {
            Employee::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'name'      => $user->name,
                    'email'     => $user->email,
                    'branch_id' => $data['branch_id'],
                ]
            );
        }

        $user->load(['roles', 'employee.branch']);

        return response()->json(['data' => $this->format($user)], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'name'      => ['sometimes', 'required', 'string', 'max:255'],
            'email'     => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password'  => ['nullable', 'string', 'min:8'],
            'role'      => ['sometimes', 'required', Rule::in(['admin', 'employee'])],
            'is_active' => ['sometimes', 'boolean'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
        ]);

        $actor = $request->user();
        $isSelf = $actor->id === $user->id;
        $newRole = $data['role'] ?? $user->getRoleNames()->first();
        $newActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $user->is_active;

        if ($isSelf && $newRole !== 'admin') {
            return response()->json([
                'message' => 'You cannot remove your own admin role.',
            ], 422);
        }

        if ($isSelf && ! $newActive) {
            return response()->json([
                'message' => 'You cannot deactivate your own account.',
            ], 422);
        }

        if ($this->isLastActiveAdmin($user) && ($newRole !== 'admin' || ! $newActive)) {
            return response()->json([
                'message' => 'Cannot demote or deactivate the last active admin.',
            ], 422);
        }

        $updates = [];
        if (array_key_exists('name', $data)) {
            $updates['name'] = $data['name'];
        }
        if (array_key_exists('email', $data)) {
            $updates['email'] = $data['email'];
        }
        if (! empty($data['password'])) {
            $updates['password'] = Hash::make($data['password']);
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }

        if ($updates !== []) {
            $user->update($updates);
        }

        if (isset($data['role'])) {
            Role::firstOrCreate(['name' => $data['role'], 'guard_name' => 'web']);
            $user->syncRoles([$data['role']]);
        }

        if (array_key_exists('branch_id', $data) && ! empty($data['branch_id'])) {
            Employee::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'name'      => $user->name,
                    'email'     => $user->email,
                    'branch_id' => $data['branch_id'],
                ]
            );
        } elseif ($user->employee) {
            $user->employee->update([
                'name'  => $user->name,
                'email' => $user->email,
            ]);
        }

        if (! $user->is_active) {
            $user->tokens()->delete();
        }

        $user->load(['roles', 'employee.branch']);

        return response()->json(['data' => $this->format($user)]);
    }

    public function toggleActive(Request $request, User $user): JsonResponse
    {
        $newActive = ! ($user->is_active ?? true);

        if ($request->user()->id === $user->id && ! $newActive) {
            return response()->json([
                'message' => 'You cannot deactivate your own account.',
            ], 422);
        }

        if (! $newActive && $this->isLastActiveAdmin($user)) {
            return response()->json([
                'message' => 'Cannot deactivate the last active admin.',
            ], 422);
        }

        $user->update(['is_active' => $newActive]);

        if (! $newActive) {
            $user->tokens()->delete();
        }

        $user->load(['roles', 'employee.branch']);

        return response()->json(['data' => $this->format($user)]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($request->user()->id === $user->id) {
            return response()->json([
                'message' => 'You cannot delete your own account.',
            ], 422);
        }

        if ($this->isLastActiveAdmin($user)) {
            return response()->json([
                'message' => 'Cannot delete the last active admin.',
            ], 422);
        }

        try {
            $user->tokens()->delete();
            $user->delete();
        } catch (QueryException) {
            return response()->json([
                'message' => 'This user has linked records and cannot be deleted. Deactivate the account instead.',
            ], 422);
        }

        return response()->json(['message' => 'User deleted.']);
    }

    private function isLastActiveAdmin(User $user): bool
    {
        if (! $user->hasRole('admin') || ! ($user->is_active ?? true)) {
            return false;
        }

        return User::role('admin')->where('is_active', true)->count() <= 1;
    }

    /**
     * @return array<string, mixed>
     */
    private function format(User $user): array
    {
        return [
            'id'          => $user->id,
            'name'        => $user->name,
            'email'       => $user->email,
            'role'        => $user->getRoleNames()->first(),
            'is_active'   => (bool) ($user->is_active ?? true),
            'branch_id'   => $user->employee?->branch_id,
            'branch_name' => $user->employee?->branch?->name,
            'created_at'  => $user->created_at?->toISOString(),
        ];
    }
}

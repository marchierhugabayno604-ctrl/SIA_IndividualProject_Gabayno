<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => seedRoles());

it('forbids a regular employee from accessing user management', function () {
    $employee = User::factory()->create();
    $employee->assignRole('employee');
    Sanctum::actingAs($employee);

    $this->getJson('/api/v1/users')->assertForbidden();
    $this->postJson('/api/v1/users', [
        'name'     => 'New User',
        'email'    => 'new@example.com',
        'password' => 'password123',
        'role'     => 'employee',
    ])->assertForbidden();
});

it('allows an admin to list, create, update, toggle active, and delete users', function () {
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    // Create
    $createRes = $this->postJson('/api/v1/users', [
        'name'     => 'Jane Staff',
        'email'    => 'jane@lotspizza.test',
        'password' => 'secret1234',
        'role'     => 'employee',
    ]);
    $createRes->assertCreated()
        ->assertJsonPath('data.email', 'jane@lotspizza.test')
        ->assertJsonPath('data.role', 'employee')
        ->assertJsonPath('data.is_active', true);

    $userId = $createRes->json('data.id');

    // List
    $this->getJson('/api/v1/users?search=jane')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $userId);

    // Update role & password
    $this->putJson("/api/v1/users/{$userId}", [
        'name'     => 'Jane Manager',
        'role'     => 'admin',
        'password' => 'newpass1234',
    ])
        ->assertOk()
        ->assertJsonPath('data.name', 'Jane Manager')
        ->assertJsonPath('data.role', 'admin');

    expect(Hash::check('newpass1234', User::find($userId)->password))->toBeTrue();

    // Toggle active -> inactive
    $this->patchJson("/api/v1/users/{$userId}/toggle-active")
        ->assertOk()
        ->assertJsonPath('data.is_active', false);

    // Delete
    $this->deleteJson("/api/v1/users/{$userId}")
        ->assertOk();

    expect(User::find($userId))->toBeNull();
});

it('prevents an admin from deactivating, demoting, or deleting themselves', function () {
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    $this->putJson("/api/v1/users/{$admin->id}", ['role' => 'employee'])
        ->assertUnprocessable();

    $this->patchJson("/api/v1/users/{$admin->id}/toggle-active")
        ->assertUnprocessable();

    $this->deleteJson("/api/v1/users/{$admin->id}")
        ->assertUnprocessable();
});

it('blocks deactivated users from logging in', function () {
    $user = User::factory()->create([
        'email'     => 'inactive@lotspizza.test',
        'password'  => Hash::make('password123'),
        'is_active' => false,
    ]);
    $user->assignRole('employee');

    $this->postJson('/api/v1/login', [
        'email'    => 'inactive@lotspizza.test',
        'password' => 'password123',
    ])->assertUnprocessable();
});

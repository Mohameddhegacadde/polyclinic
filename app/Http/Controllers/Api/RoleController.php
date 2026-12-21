<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use App\Models\Role;
use Spatie\Permission\Models\Permission;

class RoleController extends BaseController
{
    protected $model = Role::class;

    protected $searchableFields = ['name'];

    protected $sortableFields = ['id', 'name', 'created_at', 'updated_at'];

    protected $relationships = ['permissions'];

    protected $validationRules = [
        'store' => [
            'name' => 'required|string|max:255|unique:roles,name',
            'guard_name' => 'sometimes|string|max:255',
        ],
        'update' => [
            'name' => 'sometimes|required|string|max:255',
            'guard_name' => 'sometimes|string|max:255',
        ]
    ];

    public function index(Request $request)
    {
        $query = Role::query()->with('permissions:id,name')->withCount('users');
        if ($q = trim((string) $request->input('q'))) {
            $query->where('name', 'like', "%{$q}%");
        }

        return $this->paginateResponse($query->orderBy('name'), $request);
    }

    public function update(Request $request, $id)
    {
        $role = Role::find($id);
        if (! $role) {
            return $this->notFoundResponse();
        }
        if ($role->name === 'admin') {
            return $this->errorResponse('The admin role is built in and cannot be renamed.', [], 422);
        }
        $data = $request->validate(['name' => 'required|string|max:255|unique:roles,name,' . $role->id]);
        $role->update($data);

        return $this->successResponse($role->load('permissions:id,name'), 'Role updated successfully');
    }

    public function destroy($id)
    {
        $role = Role::withCount('users')->find($id);
        if (! $role) {
            return $this->notFoundResponse();
        }
        if ($role->name === 'admin') {
            return $this->errorResponse('The admin role is built in and cannot be deleted.', [], 422);
        }
        if ($role->users_count > 0) {
            return $this->errorResponse("{$role->users_count} user(s) still have this role. Move them to another role first.", [], 422);
        }
        $role->forceDelete();
        $this->logActivity('Role was deleted', $role, [], 'deleted');

        return $this->noContentResponse('Role deleted successfully');
    }

    /**
     * Assign/sync permissions to a role
     * This will add new permissions and remove ones not in the list
     */
    public function assignPermissions(Request $request, $id)
    {
        $validated = $request->validate([
            'permissions' => 'required|array',
            'permissions.*' => 'required|string|exists:permissions,name'
        ]);

        $role = Role::find($id);
        if (!$role) {
            return $this->notFoundResponse('Role not found');
        }
        if ($role->name === 'admin') {
            return $this->errorResponse('The admin role always has every permission and cannot be edited.', [], 422);
        }

        try {
            // Get current permissions
            $currentPermissions = $role->permissions->pluck('name')->toArray();
            $newPermissions = $validated['permissions'];

            // Sync permissions (this will add new ones and remove ones not in the list)
            $role->syncPermissions($newPermissions);

            // Get the updated role with permissions
            $updatedRole = Role::with('permissions')->find($id);

            // Determine what was added and removed for the response
            $addedPermissions = array_diff($newPermissions, $currentPermissions);
            $removedPermissions = array_diff($currentPermissions, $newPermissions);

            return $this->successResponse([
                'role' => $updatedRole,
                'changes' => [
                    'added_permissions' => array_values($addedPermissions),
                    'removed_permissions' => array_values($removedPermissions),
                    'total_permissions' => count($newPermissions)
                ]
            ], 'Role permissions updated successfully');

        } catch (\Exception $e) {
            return $this->errorResponse('Failed to update role permissions: ' . $e->getMessage(), [], 500);
        }
    }

    /**
     * Get all available permissions (helper endpoint)
     */
    public function getAvailablePermissions()
    {
        try {
            $permissions = Permission::select('id', 'name', 'guard_name')
                ->orderBy('name')
                ->get();

            return $this->successResponse($permissions, 'Available permissions retrieved successfully');
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to retrieve permissions: ' . $e->getMessage(), [], 500);
        }
    }
}

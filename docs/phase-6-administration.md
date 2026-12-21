# Phase 6 — Administration

Pages (sidebar → Administration): **Users** `/users`, **Roles & Permissions** `/roles`, **Settings** `/settings`, **Trash** `/trash` (Activity Logs already existed).

## Rules
- A user cannot delete/deactivate themselves or change their own role; the last active admin cannot be removed.
- Deleting a user soft-deletes them (to Trash) and revokes their tokens.
- The `admin` role is built in: cannot be renamed, deleted or have permissions edited. A role with users cannot be deleted. Roles are deleted permanently (not listed in Trash).
- Roles screen groups permissions by module (`view users` → "Users").
- Settings: clinic profile (organization) and SMTP email config with a test email. The SMTP password is never sent back to the browser; leaving it blank keeps the saved one.
- Trash lists soft-deleted patients, users, doctors, medicines, suppliers, diagnoses, medicine categories and units; restore or delete forever (blocked with a clear message if other records still reference it). Needs `view trash items`.

## API
`GET /users?q&role&status`, `POST/PATCH/DELETE /users/{id}`; `GET /roles`, `POST/PATCH/DELETE /roles/{id}`, `POST /roles/{id}/assign-permissions`, `GET /roles/permissions/available`;
`GET /trash`, `GET /trash/{type}`, `POST /trash/{type}/{id}/restore`, `DELETE /trash/{type}/{id}`.

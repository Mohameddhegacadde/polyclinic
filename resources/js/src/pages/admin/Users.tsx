import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import Field, { invalid } from "../../components/reception/Field";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { AdminUser, rolesAdminApi, UserInput, usersAdminApi } from "../../services/admin";
import { IRootState } from "../../store";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatDate } from "../../utils/format";

const roleLabel = (n?: string) => (n ? n.charAt(0).toUpperCase() + n.slice(1) : "—");
const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

const Users = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const me = useSelector((s: IRootState) => s.auth.user);
    const canCreate = hasPermission("create users");
    const canEdit = hasPermission("edit users");
    const canDelete = hasPermission("delete users");
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [role, setRole] = useState("");
    const [status, setStatus] = useState("");
    const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
    const [deleting, setDeleting] = useState<AdminUser | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, role, status };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["admin", "users", params], queryFn: () => usersAdminApi.list(params), placeholderData: keepPreviousData });
    const roles = useQuery({ queryKey: ["admin", "roles"], queryFn: () => rolesAdminApi.list() });

    const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
    const toggle = useMutation({
        mutationFn: (u: AdminUser) => usersAdminApi.update(u.id, { status: u.status === "active" ? "inactive" : "active" }),
        onSuccess: (_, u) => { toast.success(u.status === "active" ? "User deactivated" : "User activated"); refresh(); },
        onError: (e) => toast.error(errorMessage(e)),
    });
    const remove = useMutation({
        mutationFn: (id: number) => usersAdminApi.remove(id),
        onSuccess: () => { toast.success("User moved to trash"); setDeleting(null); refresh(); },
        onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
    });
    const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

    const columns: Column<AdminUser>[] = [
        {
            key: "name", header: "User",
            render: (u) => (
                <div className="d-flex align-items-center gap-2">
                    <span className="avatar avatar-rounded bg-primary text-white fw-semibold d-flex align-items-center justify-content-center" style={{ width: 36, height: 36, fontSize: 13 }}>{initials(u.name)}</span>
                    <div>
                        <span className="fw-medium text-dark">{u.name}{u.id === me?.id && <span className="badge badge-soft-primary ms-2">You</span>}</span>
                        <span className="d-block fs-12 text-muted">{u.email}</span>
                    </div>
                </div>
            ),
        },
        { key: "role", header: "Role", render: (u) => <span className="badge badge-soft-info">{roleLabel(u.roles[0]?.name)}</span> },
        { key: "phone", header: "Phone", className: "pc-nowrap", render: (u) => u.phone || <span className="text-muted">—</span> },
        { key: "joined", header: "Joined", className: "pc-nowrap", render: (u) => formatDate(u.created_at) },
        { key: "status", header: "Status", render: (u) => (u.status === "active" ? <span className="badge badge-soft-success">Active</span> : <span className="badge badge-soft-secondary">Inactive</span>) },
        {
            key: "actions", header: "Actions", className: "text-end",
            render: (u) => (
                <RowActions
                    actions={[
                        { label: "Edit user", icon: "icon-pencil", tone: "edit", hidden: !canEdit, onClick: () => setEditing(u) },
                        { label: u.status === "active" ? "Deactivate" : "Activate", icon: u.status === "active" ? "icon-user-x" : "icon-user-check", hidden: !canEdit || u.id === me?.id, onClick: () => toggle.mutate(u) },
                        { label: "Delete user", icon: "icon-trash-2", tone: "danger", hidden: !canDelete || u.id === me?.id, onClick: () => setDeleting(u) },
                    ]}
                />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Users"
                crumbs={["Administration", "Users"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh"><i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} /></button>
                        {canCreate && <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}><i className="icon-user-plus me-1" />Add User</button>}
                    </>
                }
            />
            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Name, email or phone" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-3">
                            <label className="form-label fs-13 mb-1">Role</label>
                            <select className="form-select" value={role} onChange={(e) => reset(setRole)(e.target.value)}>
                                <option value="">All roles</option>
                                {(roles.data?.data ?? []).map((r) => <option key={r.id} value={r.name}>{roleLabel(r.name)}</option>)}
                            </select>
                        </div>
                        <div className="col-lg-2 col-md-3">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <select className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(u) => u.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No users found"
                        emptyMessage="Add staff accounts and give each one a role."
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <UserModal target={editing} roles={roles.data?.data ?? []} onClose={() => setEditing(null)} onSaved={refresh} />
            <ConfirmModal open={!!deleting} title="Delete user" message={<>Move <strong>{deleting?.name}</strong> to the trash? They will be signed out and unable to log in. You can restore them from Trash.</>} confirmLabel="Delete" submitting={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </>
    );
};

const blank: UserInput = { name: "", email: "", phone: "", address: "", status: "active", role_id: "", password: "", password_confirmation: "" };

const UserModal = ({ target, roles, onClose, onSaved }: { target: AdminUser | "new" | null; roles: { id: number; name: string }[]; onClose: () => void; onSaved: () => void }) => {
    const isNew = target === "new";
    const [form, setForm] = useState<UserInput>(blank);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setErrors({});
        if (target && target !== "new") setForm({ name: target.name, email: target.email, phone: target.phone ?? "", address: target.address ?? "", status: target.status, role_id: target.roles[0]?.id ?? "", password: "", password_confirmation: "" });
        else setForm(blank);
    }, [target]);

    const save = useMutation({
        mutationFn: () => {
            const body: Partial<UserInput> = { name: form.name, email: form.email, phone: form.phone || undefined, address: form.address || undefined, role_id: form.role_id };
            if (!isNew) body.status = form.status;
            if (form.password) { body.password = form.password; body.password_confirmation = form.password_confirmation; }
            return isNew ? usersAdminApi.create(body as UserInput) : usersAdminApi.update((target as AdminUser).id, body);
        },
        onSuccess: () => { toast.success(isNew ? "User created" : "User updated"); onSaved(); onClose(); },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });
    const set = <K extends keyof UserInput>(k: K, v: UserInput[K]) => setForm((f) => ({ ...f, [k]: v }));
    const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); save.mutate(); };

    return (
        <Modal
            open={target !== null}
            title={isNew ? "Add User" : "Edit User"}
            size="lg"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="submit" form="user-form" className="btn btn-primary" disabled={save.isPending}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save</button>
                </>
            }
        >
            <form id="user-form" onSubmit={submit} noValidate>
                <div className="pc-form-section">Account</div>
                <div className="row">
                    <Field label="Full name" required error={errors.name} className="col-md-6 mb-3">
                        <input className={`form-control${invalid(errors.name)}`} placeholder="e.g. Amina Hassan" value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
                    </Field>
                    <Field label="Email" required error={errors.email} className="col-md-6 mb-3">
                        <input type="email" className={`form-control${invalid(errors.email)}`} placeholder="name@clinic.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
                    </Field>
                    <Field label="Role" required error={errors.role_id} className="col-md-6 mb-3">
                        <select className={`form-select${invalid(errors.role_id)}`} value={form.role_id} onChange={(e) => set("role_id", e.target.value ? Number(e.target.value) : "")}>
                            <option value="">Select a role…</option>
                            {roles.map((r) => <option key={r.id} value={r.id}>{roleLabel(r.name)}</option>)}
                        </select>
                    </Field>
                    <Field label="Phone" error={errors.phone} className="col-md-6 mb-3">
                        <input type="tel" className={`form-control${invalid(errors.phone)}`} placeholder="e.g. +252 61 000 0000" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
                    </Field>
                    <Field label="Address" error={errors.address} className="col-12 mb-3">
                        <input className="form-control" placeholder="City or street (optional)" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} />
                    </Field>
                </div>
                <div className="pc-form-section">{isNew ? "Password" : "Change password (optional)"}</div>
                <div className="row">
                    <Field label="Password" required={isNew} error={errors.password} className="col-md-6 mb-3" hint="At least 8 characters">
                        <input type="password" autoComplete="new-password" className={`form-control${invalid(errors.password)}`} placeholder={isNew ? "Create a password" : "Leave blank to keep the current one"} value={form.password ?? ""} onChange={(e) => set("password", e.target.value)} />
                    </Field>
                    <Field label="Confirm password" required={isNew} error={errors.password_confirmation} className="col-md-6 mb-3">
                        <input type="password" autoComplete="new-password" className={`form-control${invalid(errors.password_confirmation)}`} placeholder="Repeat the password" value={form.password_confirmation ?? ""} onChange={(e) => set("password_confirmation", e.target.value)} />
                    </Field>
                </div>
                {!isNew && (
                    <div className="form-check form-switch">
                        <input id="u-active" className="form-check-input" type="checkbox" checked={form.status === "active"} onChange={(e) => set("status", e.target.checked ? "active" : "inactive")} />
                        <label className="form-check-label" htmlFor="u-active">Active (can sign in)</label>
                    </div>
                )}
            </form>
        </Modal>
    );
};

export default Users;

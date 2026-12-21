import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import Field, { invalid } from "../../components/reception/Field";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import SettingsTabs from "../../components/layout/SettingsTabs";
import Pagination from "../../components/ui/Pagination";
import ImagePicker from "../../components/ui/ImagePicker";
import RowActions from "../../components/ui/RowActions";
import UserAvatar from "../../components/ui/UserAvatar";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { AdminUser, rolesAdminApi, UserInput, usersAdminApi } from "../../services/admin";
import { IRootState } from "../../store";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatDate } from "../../utils/format";
import SearchSelect from "../../components/ui/SearchSelect";

const roleLabel = (n?: string) => (n ? n.charAt(0).toUpperCase() + n.slice(1) : "—");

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
    const [toggling, setToggling] = useState<AdminUser | null>(null);
    const [resetting, setResetting] = useState<AdminUser | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, role, status };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["admin", "users", params], queryFn: () => usersAdminApi.list(params), placeholderData: keepPreviousData });
    const roles = useQuery({ queryKey: ["admin", "roles"], queryFn: () => rolesAdminApi.list() });

    const refresh = () => {
        qc.invalidateQueries({ queryKey: ["admin"] });
        // A deactivated doctor must disappear from doctor dropdowns at once.
        qc.invalidateQueries({ queryKey: ["doctors"] });
        // Your own name or picture may have changed: refresh the signed-in user too.
        qc.invalidateQueries({ queryKey: ["auth", "me"] });
    };
    const toggle = useMutation({
        mutationFn: (u: AdminUser) => usersAdminApi.update(u.id, { status: u.status === "active" ? "inactive" : "active" }),
        onSuccess: (_, u) => { toast.success(u.status === "active" ? `${u.name} deactivated and signed out` : `${u.name} activated`); setToggling(null); refresh(); },
        onError: (e) => { toast.error(errorMessage(e)); setToggling(null); },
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
                    <UserAvatar name={u.name} image={u.profile_image} size={36} />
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
                        { label: "Reset password", icon: "icon-key-round", tone: "warning", hidden: !canEdit || u.id === me?.id, onClick: () => setResetting(u) },
                        u.status === "active"
                            ? { label: "Deactivate user", icon: "icon-user-round-x", tone: "warning", hidden: !canEdit || u.id === me?.id, onClick: () => setToggling(u) }
                            : { label: "Activate user", icon: "icon-user-round-check", tone: "success", hidden: !canEdit || u.id === me?.id, onClick: () => setToggling(u) },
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
                crumbs={["Settings", "Users"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh"><i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} /></button>
                        {canCreate && <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}><i className="icon-user-plus me-1" />Add User</button>}
                    </>
                }
            />
            <SettingsTabs />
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
                            <SearchSelect className="form-select" value={role} onChange={(e) => reset(setRole)(e.target.value)}>
                                <option value="">All roles</option>
                                {(roles.data?.data ?? []).map((r) => <option key={r.id} value={r.name}>{roleLabel(r.name)}</option>)}
                            </SearchSelect>
                        </div>
                        <div className="col-lg-2 col-md-3">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </SearchSelect>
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
            <ConfirmModal
                open={!!toggling}
                title={toggling?.status === "active" ? "Deactivate user" : "Activate user"}
                message={
                    toggling?.status === "active" ? (
                        <><strong>{toggling?.name}</strong> will be signed out on every device and cannot sign in until you activate the account again.</>
                    ) : (
                        <><strong>{toggling?.name}</strong> will be able to sign in again with their current password.</>
                    )
                }
                confirmLabel={toggling?.status === "active" ? "Deactivate" : "Activate"}
                tone={toggling?.status === "active" ? "danger" : "primary"}
                submitting={toggle.isPending}
                onClose={() => setToggling(null)}
                onConfirm={() => toggling && toggle.mutate(toggling)}
            />
            <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
            <ConfirmModal open={!!deleting} title="Delete user" message={<>Move <strong>{deleting?.name}</strong> to the trash? They will be signed out and unable to log in. You can restore them from Trash.</>} confirmLabel="Delete" submitting={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </>
    );
};

/** 10 characters, no look-alikes (0/O, 1/l/I), always with a letter and a digit. */
const generatePassword = () => {
    const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    const digits = "23456789";
    const all = letters + digits;
    const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
    const chars = [pick(letters), pick(digits), ...Array.from({ length: 8 }, () => pick(all))];
    return chars.sort(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 - 0.5).join("");
};

const ResetPasswordModal = ({ user, onClose }: { user: AdminUser | null; onClose: () => void }) => {
    const [pw, setPw] = useState("");
    const [pw2, setPw2] = useState("");
    const [show, setShow] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setPw("");
        setPw2("");
        setShow(false);
        setErrors({});
    }, [user]);

    const save = useMutation({
        mutationFn: () => usersAdminApi.resetPassword(user!.id, pw, pw2),
        onSuccess: () => {
            toast.success(`Password reset for ${user?.name}. Give them the new password; they have been signed out.`);
            onClose();
        },
        onError: (e) => {
            const f = fieldErrors(e);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(e));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (pw.length < 8) errs.password = "Use at least 8 characters.";
        if (pw !== pw2) errs.password_confirmation = "The passwords do not match.";
        setErrors(errs);
        if (!Object.keys(errs).length) save.mutate();
    };

    const generate = () => {
        const p = generatePassword();
        setPw(p);
        setPw2(p);
        setShow(true);
        setErrors({});
    };

    return (
        <Modal
            open={user !== null}
            title="Reset Password"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={save.isPending}>Cancel</button>
                    <button type="submit" form="reset-pw-form" className="btn btn-primary" disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Reset Password
                    </button>
                </>
            }
        >
            <form id="reset-pw-form" onSubmit={submit} noValidate>
                <div className="d-flex align-items-center gap-2 bg-light rounded p-2 mb-3">
                    <UserAvatar name={user?.name} image={user?.profile_image} size={36} />
                    <div className="min-w-0">
                        <span className="fw-medium text-dark d-block text-truncate">{user?.name}</span>
                        <span className="fs-12 text-muted">{user?.email}</span>
                    </div>
                </div>
                <Field label="New password" required error={errors.password} htmlFor="rp-pass" hint="At least 8 characters">
                    <div className="input-group">
                        <input id="rp-pass" type={show ? "text" : "password"} autoComplete="new-password" className={`form-control${invalid(errors.password)}`} value={pw} onChange={(e) => { setPw(e.target.value); setErrors((x) => ({ ...x, password: "" })); }} autoFocus />
                        <button type="button" className="btn btn-white border" onClick={() => setShow((s) => !s)} title={show ? "Hide password" : "Show password"} aria-label={show ? "Hide password" : "Show password"}>
                            <i className={show ? "icon-eye-off" : "icon-eye"} />
                        </button>
                        <button type="button" className="btn btn-white border" onClick={generate} title="Generate a password">
                            <i className="icon-wand-sparkles me-1" />Generate
                        </button>
                    </div>
                </Field>
                <Field label="Confirm new password" required error={errors.password_confirmation} htmlFor="rp-pass2">
                    <input id="rp-pass2" type={show ? "text" : "password"} autoComplete="new-password" className={`form-control${invalid(errors.password_confirmation)}`} value={pw2} onChange={(e) => { setPw2(e.target.value); setErrors((x) => ({ ...x, password_confirmation: "" })); }} />
                </Field>
                <p className="fs-13 text-muted mb-0">
                    <i className="icon-info me-1" />
                    {user?.name} will be signed out on every device and must sign in with the new password.
                </p>
            </form>
        </Modal>
    );
};

const blank: UserInput = { name: "", email: "", phone: "", status: "active", role_id: "", password: "", password_confirmation: "" };

const UserModal = ({ target, roles, onClose, onSaved }: { target: AdminUser | "new" | null; roles: { id: number; name: string }[]; onClose: () => void; onSaved: () => void }) => {
    const isNew = target === "new";
    const existing = target && target !== "new" ? target : null;
    const meId = useSelector((s: IRootState) => s.auth.user?.id);
    const isSelf = !!existing && existing.id === meId;
    const [form, setForm] = useState<UserInput>(blank);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [image, setImage] = useState<File | null>(null);
    const [currentImage, setCurrentImage] = useState<string | null>(null);

    useEffect(() => {
        setErrors({});
        setImage(null);
        setCurrentImage(existing?.profile_image ?? null);
        if (existing) setForm({ name: existing.name, email: existing.email, phone: existing.phone ?? "", status: existing.status, role_id: existing.roles[0]?.id ?? "", password: "", password_confirmation: "" });
        else setForm(blank);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);

    const save = useMutation({
        mutationFn: async () => {
            const body: Partial<UserInput> = { name: form.name.trim(), email: form.email.trim(), phone: form.phone?.trim() || undefined, role_id: isSelf ? undefined : form.role_id };
            if (!isNew) body.status = form.status;
            if (form.password) {
                body.password = form.password;
                body.password_confirmation = form.password_confirmation;
            }
            const user = isNew ? await usersAdminApi.create(body as UserInput) : await usersAdminApi.update(existing!.id, body);
            if (image) {
                try {
                    await usersAdminApi.uploadImage(user.id, image);
                } catch (e) {
                    // The account is saved; only the picture failed.
                    toast.error(`${isNew ? "User created" : "User saved"}, but the picture was not uploaded: ${errorMessage(e)}`);
                    return "partial" as const;
                }
            }
            return "ok" as const;
        },
        onSuccess: (result) => {
            if (result === "ok") toast.success(isNew ? "User created" : "User updated");
            onSaved();
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });

    const removeImage = useMutation({
        mutationFn: () => usersAdminApi.removeImage(existing!.id),
        onSuccess: () => {
            setCurrentImage(null);
            toast.success("Picture removed");
            onSaved();
        },
        onError: (e) => toast.error(errorMessage(e)),
    });

    const set = <K extends keyof UserInput>(k: K, v: UserInput[K]) => {
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((e) => ({ ...e, [k]: "" }));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (!form.name.trim()) errs.name = "Enter the user's name.";
        if (!form.email.trim()) errs.email = "Enter an email address.";
        if (!form.role_id) errs.role_id = "Choose a role.";
        if (isNew && !form.password) errs.password = "Enter a password.";
        if (form.password && form.password.length < 8) errs.password = "Use at least 8 characters.";
        if (form.password && form.password !== form.password_confirmation) errs.password_confirmation = "The passwords do not match.";
        setErrors(errs);
        if (Object.keys(errs).length === 0) save.mutate();
    };

    return (
        <Modal
            open={target !== null}
            title={isNew ? "Add User" : "Edit User"}
            size="lg"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={save.isPending}>Cancel</button>
                    <button type="submit" form="user-form" className="btn btn-primary" disabled={save.isPending}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save</button>
                </>
            }
        >
            <form id="user-form" onSubmit={submit} noValidate>
                <div className="row">
                    <Field label="Full name" required error={errors.name} className="col-md-6 mb-3" htmlFor="u-name">
                        <input id="u-name" className={`form-control${invalid(errors.name)}`} placeholder="e.g. Amina Hassan" maxLength={255} value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
                    </Field>
                    <Field label="Phone" error={errors.phone} className="col-md-6 mb-3" htmlFor="u-phone">
                        <input id="u-phone" type="tel" className={`form-control${invalid(errors.phone)}`} placeholder="e.g. +252 61 000 0000" maxLength={20} value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
                    </Field>
                    <Field label="Email" required error={errors.email} className="col-md-6 mb-3" htmlFor="u-email">
                        <input id="u-email" type="email" className={`form-control${invalid(errors.email)}`} placeholder="name@clinic.com" maxLength={255} value={form.email} onChange={(e) => set("email", e.target.value)} />
                    </Field>
                    <Field label="Role" required error={errors.role_id} className="col-md-6 mb-3" htmlFor="u-role" hint={isSelf ? "You can't change your own role." : undefined}>
                        <SearchSelect id="u-role" disabled={isSelf} className={`form-select${invalid(errors.role_id)}`} value={form.role_id} onChange={(e) => set("role_id", e.target.value ? Number(e.target.value) : "")}>
                            <option value="">Select a role…</option>
                            {roles.map((r) => <option key={r.id} value={r.id}>{roleLabel(r.name)}</option>)}
                        </SearchSelect>
                    </Field>
                    <Field label="Password" required={isNew} error={errors.password} className="col-md-6 mb-3" htmlFor="u-pass" hint={isNew ? "At least 8 characters" : "Leave blank to keep the current password"}>
                        <input id="u-pass" type="password" autoComplete="new-password" className={`form-control${invalid(errors.password)}`} placeholder={isNew ? "Create a password" : "New password (optional)"} value={form.password ?? ""} onChange={(e) => set("password", e.target.value)} />
                    </Field>
                    <Field label="Confirm password" required={isNew} error={errors.password_confirmation} className="col-md-6 mb-3" htmlFor="u-pass2">
                        <input id="u-pass2" type="password" autoComplete="new-password" className={`form-control${invalid(errors.password_confirmation)}`} placeholder="Repeat the password" value={form.password_confirmation ?? ""} onChange={(e) => set("password_confirmation", e.target.value)} />
                    </Field>
                    <Field label="Picture" className="col-12 mb-3">
                        <ImagePicker
                            name={form.name}
                            current={currentImage}
                            file={image}
                            onFile={setImage}
                            onRemove={existing ? () => removeImage.mutate() : undefined}
                            busy={save.isPending || removeImage.isPending}
                        />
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

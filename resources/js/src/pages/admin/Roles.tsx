import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import ConfirmModal from "../../components/ui/ConfirmModal";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import SettingsTabs from "../../components/layout/SettingsTabs";
import PageLoader from "../../components/ui/PageLoader";
import { usePermission } from "../../hooks/usePermission";
import { AdminRole, rolesAdminApi } from "../../services/admin";
import { errorMessage, fieldErrors } from "../../utils/apiError";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "view users" -> module "users"; "dispense prescriptions" -> "prescriptions". */
const moduleOf = (perm: string) => perm.split(" ").slice(1).join(" ") || perm;

const Roles = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const canCreate = hasPermission("create roles");
    const canEdit = hasPermission("edit roles");
    const canDelete = hasPermission("delete roles");
    const [naming, setNaming] = useState<AdminRole | "new" | null>(null);
    const [editing, setEditing] = useState<AdminRole | null>(null);
    const [deleting, setDeleting] = useState<AdminRole | null>(null);

    const { data, isLoading, isError, error } = useQuery({ queryKey: ["admin", "roles"], queryFn: () => rolesAdminApi.list() });
    const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });

    const remove = useMutation({
        mutationFn: (id: number) => rolesAdminApi.remove(id),
        onSuccess: () => { toast.success("Role deleted"); setDeleting(null); refresh(); },
        onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
    });

    const roles = data?.data ?? [];

    return (
        <>
            <PageHeader
                title="Roles & Permissions"
                crumbs={["Settings", "Roles & Permissions"]}
                actions={canCreate && <button type="button" className="btn btn-primary" onClick={() => setNaming("new")}><i className="icon-circle-plus me-1" />New Role</button>}
            />
            <SettingsTabs />
            {isLoading ? <PageLoader /> : isError ? <p className="text-danger">{errorMessage(error)}</p> : (
                <div className="row">
                    {roles.map((r) => {
                        const isAdmin = r.name === "admin";
                        return (
                            <div key={r.id} className="col-xl-3 col-md-6 d-flex">
                                <div className="card flex-fill">
                                    <div className="card-body d-flex flex-column">
                                        <div className="d-flex align-items-center gap-2 mb-2">
                                            <span className="pc-role-ico"><i className={isAdmin ? "icon-shield-check" : "icon-shield"} /></span>
                                            <h5 className="mb-0">{cap(r.name)}</h5>
                                            {isAdmin && <span className="badge badge-soft-primary ms-auto">Built-in</span>}
                                        </div>
                                        <p className="fs-13 text-muted mb-3">
                                            {isAdmin ? "Full access to everything." : `${r.permissions.length} permissions`}
                                            <span className="d-block mt-1"><i className="icon-users me-1" />{r.users_count} {r.users_count === 1 ? "user" : "users"}</span>
                                        </p>
                                        <div className="mt-auto d-flex gap-2">
                                            <button type="button" className="btn btn-outline-primary btn-sm flex-fill" onClick={() => setEditing(r)}>
                                                <i className="icon-key me-1" />{canEdit && !isAdmin ? "Permissions" : "View"}
                                            </button>
                                            {canEdit && !isAdmin && <button type="button" className="pc-act edit" title="Rename role" aria-label="Rename role" onClick={() => setNaming(r)}><i className="icon-pencil" /></button>}
                                            {canDelete && !isAdmin && <button type="button" className="pc-act danger" title="Delete role" aria-label="Delete role" onClick={() => setDeleting(r)}><i className="icon-trash-2" /></button>}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <NameModal target={naming} onClose={() => setNaming(null)} onSaved={(r) => { refresh(); if (naming === "new") setEditing(r); }} />
            <PermissionsModal role={editing} readOnly={!canEdit || editing?.name === "admin"} onClose={() => setEditing(null)} onSaved={refresh} />
            <ConfirmModal open={!!deleting} title="Delete role" message={<>Delete the <strong>{deleting?.name}</strong> role? A role that still has users cannot be deleted.</>} confirmLabel="Delete" submitting={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </>
    );
};

const NameModal = ({ target, onClose, onSaved }: { target: AdminRole | "new" | null; onClose: () => void; onSaved: (r: AdminRole) => void }) => {
    const [name, setName] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    useEffect(() => { setErrors({}); setName(target && target !== "new" ? target.name : ""); }, [target]);

    const save = useMutation({
        mutationFn: () => (target === "new" ? rolesAdminApi.create(name.trim().toLowerCase()) : rolesAdminApi.rename((target as AdminRole).id, name.trim().toLowerCase())),
        onSuccess: (r) => { toast.success("Role saved"); onSaved(r); onClose(); },
        onError: (e) => { const f = fieldErrors(e); setErrors(f); if (!Object.keys(f).length) toast.error(errorMessage(e)); },
    });
    const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); save.mutate(); };

    return (
        <Modal
            open={target !== null}
            title={target === "new" ? "New Role" : "Rename Role"}
            size="sm"
            onClose={onClose}
            footer={<><button type="button" className="btn btn-white" onClick={onClose}>Cancel</button><button type="submit" form="role-form" className="btn btn-primary" disabled={save.isPending || !name.trim()}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}{target === "new" ? "Create & set permissions" : "Save"}</button></>}
        >
            <form id="role-form" onSubmit={submit} noValidate>
                <Field label="Role name" required error={errors.name} className="mb-0" hint="e.g. nurse, lab technician">
                    <input className={`form-control${invalid(errors.name)}`} placeholder="e.g. nurse" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                </Field>
            </form>
        </Modal>
    );
};

const PermissionsModal = ({ role, readOnly, onClose, onSaved }: { role: AdminRole | null; readOnly: boolean; onClose: () => void; onSaved: () => void }) => {
    const all = useQuery({ queryKey: ["admin", "permissions"], queryFn: rolesAdminApi.permissions, enabled: role !== null });
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [filter, setFilter] = useState("");
    useEffect(() => { setPicked(new Set(role?.permissions.map((p) => p.name) ?? [])); setFilter(""); }, [role]);

    const groups = useMemo(() => {
        const map = new Map<string, string[]>();
        (all.data ?? []).filter((p) => p.name.includes(filter.toLowerCase())).forEach((p) => {
            const m = moduleOf(p.name);
            map.set(m, [...(map.get(m) ?? []), p.name]);
        });
        return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    }, [all.data, filter]);

    const save = useMutation({
        mutationFn: () => rolesAdminApi.setPermissions(role!.id, [...picked]),
        onSuccess: () => { toast.success("Permissions saved"); onSaved(); onClose(); },
        onError: (e) => toast.error(errorMessage(e)),
    });
    const toggle = (name: string) => setPicked((s) => { const n = new Set(s); n.has(name) ? n.delete(name) : n.add(name); return n; });
    const toggleGroup = (names: string[]) => setPicked((s) => { const n = new Set(s); const all = names.every((x) => n.has(x)); names.forEach((x) => (all ? n.delete(x) : n.add(x))); return n; });

    return (
        <Modal
            open={role !== null}
            title={role ? `${cap(role.name)} — permissions` : "Permissions"}
            size="xl"
            onClose={onClose}
            footer={
                <>
                    <span className="me-auto fs-13 text-muted">{picked.size} selected</span>
                    <button type="button" className="btn btn-white" onClick={onClose}>{readOnly ? "Close" : "Cancel"}</button>
                    {!readOnly && <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save permissions</button>}
                </>
            }
        >
            {role?.name === "admin" && <div className="alert alert-info py-2 fs-13">The admin role always has every permission and cannot be changed.</div>}
            <div className="input-icon input-icon-start position-relative mb-3">
                <span className="input-icon-addon"><i className="icon-search" /></span>
                <input type="search" className="form-control" placeholder="Filter permissions (e.g. patients)" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            {all.isLoading ? <PageLoader /> : (
                <div className="row g-3">
                    {groups.map(([mod, names]) => {
                        const on = names.filter((n) => picked.has(n)).length;
                        return (
                            <div key={mod} className="col-lg-4 col-md-6">
                                <div className="border rounded h-100">
                                    <div className="d-flex align-items-center justify-content-between px-3 py-2 bg-light rounded-top">
                                        <span className="fw-semibold text-dark">{cap(mod)}</span>
                                        <button type="button" className="btn btn-link btn-sm p-0" disabled={readOnly} onClick={() => toggleGroup(names)}>{on === names.length ? "Clear" : "All"} <span className="text-muted">({on}/{names.length})</span></button>
                                    </div>
                                    <div className="p-3 pt-2">
                                        {names.map((n) => (
                                            <div key={n} className="form-check form-switch my-1">
                                                <input id={`p-${n}`} className="form-check-input" type="checkbox" checked={picked.has(n)} disabled={readOnly} onChange={() => toggle(n)} />
                                                <label className="form-check-label fs-13" htmlFor={`p-${n}`}>{cap(n)}</label>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {groups.length === 0 && <p className="text-muted text-center py-4 mb-0">No permission matches “{filter}”.</p>}
                </div>
            )}
        </Modal>
    );
};

export default Roles;

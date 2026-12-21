import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { SupplierInput, suppliersApi } from "../../services/pharmacy";
import { Supplier } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";

const blank: SupplierInput = { supplier_name: "", contact_person: "", phone: "", email: "", address: "", is_active: true };

const Suppliers = () => {
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage suppliers");
    const qc = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [active, setActive] = useState("");
    const [editing, setEditing] = useState<Supplier | "new" | null>(null);
    const [deleting, setDeleting] = useState<Supplier | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, active };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["suppliers", "list", params], queryFn: () => suppliersApi.list(params), placeholderData: keepPreviousData });

    const remove = useMutation({
        mutationFn: (id: number) => suppliersApi.remove(id),
        onSuccess: () => {
            toast.success("Supplier deleted");
            setDeleting(null);
            qc.invalidateQueries({ queryKey: ["suppliers"] });
        },
        onError: (err) => {
            toast.error(Object.values(fieldErrors(err))[0] ?? errorMessage(err));
            setDeleting(null);
        },
    });

    const columns: Column<Supplier>[] = [
        {
            key: "name",
            header: "Supplier",
            render: (s) => (
                <div>
                    <span className="fw-medium text-dark">{s.supplier_name}</span>
                    {s.address && <span className="d-block fs-12 text-muted">{s.address}</span>}
                </div>
            ),
        },
        { key: "contact", header: "Contact person", render: (s) => s.contact_person || <span className="text-muted">—</span> },
        { key: "phone", header: "Phone", className: "pc-nowrap", render: (s) => s.phone || <span className="text-muted">—</span> },
        { key: "email", header: "Email", render: (s) => s.email || <span className="text-muted">—</span> },
        { key: "po", header: "Purchases", className: "text-center", render: (s) => s.purchases_count ?? 0 },
        { key: "status", header: "Status", render: (s) => (s.is_active ? <span className="badge badge-soft-success">Active</span> : <span className="badge badge-soft-secondary">Inactive</span>) },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (s) => (
                <RowActions
                    actions={[
                        { label: "Edit supplier", icon: "icon-pencil", tone: "edit", hidden: !canManage, onClick: () => setEditing(s) },
                        { label: "Delete supplier", icon: "icon-trash-2", tone: "danger", hidden: !canManage, onClick: () => setDeleting(s) },
                    ]}
                />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Suppliers"
                crumbs={["Pharmacy", "Suppliers"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {canManage && (
                            <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                                <i className="icon-circle-plus me-1" />
                                Add Supplier
                            </button>
                        )}
                    </>
                }
            />
            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-7">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Name, contact person or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-5">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <select className="form-select" value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }}>
                                <option value="">All suppliers</option>
                                <option value="1">Active</option>
                                <option value="0">Inactive</option>
                            </select>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(s) => s.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No suppliers yet"
                        emptyMessage="Add the companies you buy medicines from."
                        onRowClick={canManage ? (s) => setEditing(s) : undefined}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <SupplierModal target={editing} onClose={() => setEditing(null)} />
            <ConfirmModal
                open={!!deleting}
                title="Delete supplier"
                message={<>Delete <strong>{deleting?.supplier_name}</strong>? A supplier with purchase records cannot be deleted; mark it inactive instead.</>}
                confirmLabel="Delete"
                submitting={remove.isPending}
                onClose={() => setDeleting(null)}
                onConfirm={() => deleting && remove.mutate(deleting.id)}
            />
        </>
    );
};

const SupplierModal = ({ target, onClose }: { target: Supplier | "new" | null; onClose: () => void }) => {
    const qc = useQueryClient();
    const [form, setForm] = useState<SupplierInput>(blank);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setErrors({});
        setForm(target && target !== "new" ? { supplier_name: target.supplier_name, contact_person: target.contact_person ?? "", phone: target.phone ?? "", email: target.email ?? "", address: target.address ?? "", is_active: target.is_active } : blank);
    }, [target]);

    const save = useMutation({
        mutationFn: () => {
            const body = { ...form, contact_person: form.contact_person || undefined, phone: form.phone || undefined, email: form.email || undefined, address: form.address || undefined };
            return target === "new" ? suppliersApi.create(body) : suppliersApi.update((target as Supplier).id, body);
        },
        onSuccess: () => {
            toast.success(target === "new" ? "Supplier added" : "Supplier updated");
            qc.invalidateQueries({ queryKey: ["suppliers"] });
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });
    const set = <K extends keyof SupplierInput>(k: K, v: SupplierInput[K]) => setForm((f) => ({ ...f, [k]: v }));
    const submit = (e: FormEvent) => {
        e.preventDefault();
        setErrors({});
        save.mutate();
    };

    return (
        <Modal
            open={target !== null}
            title={target === "new" ? "Add Supplier" : "Edit Supplier"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="submit" form="supplier-form" className="btn btn-primary" disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="supplier-form" onSubmit={submit} noValidate>
                <Field label="Supplier name" required error={errors.supplier_name}>
                    <input className={`form-control${invalid(errors.supplier_name)}`} placeholder="e.g. MediSupply Ltd" value={form.supplier_name} onChange={(e) => set("supplier_name", e.target.value)} autoFocus />
                </Field>
                <div className="row">
                    <Field label="Contact person" error={errors.contact_person} className="col-md-6 mb-3">
                        <input className="form-control" placeholder="Name of your contact" value={form.contact_person ?? ""} onChange={(e) => set("contact_person", e.target.value)} />
                    </Field>
                    <Field label="Phone" error={errors.phone} className="col-md-6 mb-3">
                        <input type="tel" className={`form-control${invalid(errors.phone)}`} placeholder="e.g. +252 61 000 0000" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
                    </Field>
                </div>
                <Field label="Email" error={errors.email}>
                    <input type="email" className={`form-control${invalid(errors.email)}`} placeholder="name@company.com" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} />
                </Field>
                <Field label="Address" error={errors.address}>
                    <input className="form-control" placeholder="City, street or warehouse location" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} />
                </Field>
                <div className="form-check form-switch">
                    <input id="sup-active" className="form-check-input" type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
                    <label className="form-check-label" htmlFor="sup-active">Active (can be chosen on new purchases)</label>
                </div>
            </form>
        </Modal>
    );
};

export default Suppliers;

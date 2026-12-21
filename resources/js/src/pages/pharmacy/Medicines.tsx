import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import Field, { invalid } from "../../components/reception/Field";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { MedicineInput, medicinesAdminApi } from "../../services/pharmacy";
import { Medicine } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { formatMoney, formatNumber } from "../../utils/format";
import ConfirmModal from "../../components/ui/ConfirmModal";
import RowActions from "../../components/ui/RowActions";

const FORMS = ["Tablet", "Capsule", "Syrup", "Suspension", "Injection", "Cream", "Ointment", "Drops", "Inhaler", "Sachet", "Other"];

export const StockBadge = ({ stock, reorder }: { stock: number; reorder: number }) => {
    if (stock <= 0) return <span className="badge badge-soft-danger">Out of stock</span>;
    if (reorder > 0 && stock <= reorder) return <span className="badge badge-soft-warning">Low stock</span>;
    return <span className="badge badge-soft-success">In stock</span>;
};

const empty = (): MedicineInput => ({
    generic_name: "",
    brand_name: "",
    strength: "",
    dosage_form: "Tablet",
    medicine_code: "",
    barcode: "",
    category_id: null,
    unit_id: 0,
    reorder_level: 0,
    default_sale_price: 0,
    is_prescription_required: true,
    is_active: true,
});

const Medicines = () => {
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage medicines");
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [stock, setStock] = useState("");
    const [active, setActive] = useState("");
    const [editing, setEditing] = useState<Medicine | "new" | null>(null);
    const [deleting, setDeleting] = useState<Medicine | null>(null);
    const queryClient = useQueryClient();
    const remove = useMutation({
        mutationFn: (id: number) => medicinesAdminApi.remove(id),
        onSuccess: () => {
            toast.success("Medicine deleted");
            setDeleting(null);
            queryClient.invalidateQueries({ queryKey: ["medicines"] });
        },
        onError: (err) => {
            toast.error(errorMessage(err));
            setDeleting(null);
        },
    });
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, stock, active };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["medicines", "list", params],
        queryFn: () => medicinesAdminApi.list(params),
        placeholderData: keepPreviousData,
    });
    const reset = <T,>(set: (v: T) => void) => (v: T) => {
        set(v);
        setPage(1);
    };

    const columns: Column<Medicine>[] = [
        { key: "code", header: "Code", className: "pc-nowrap", render: (m) => <span className="fw-medium text-primary">{m.medicine_code}</span> },
        {
            key: "name",
            header: "Medicine",
            render: (m) => (
                <div>
                    <span className="fw-medium text-dark">
                        {m.generic_name} {m.strength}
                    </span>
                    <span className="d-block fs-12 text-muted">{[m.brand_name, m.dosage_form].filter(Boolean).join(" · ")}</span>
                </div>
            ),
        },
        { key: "cat", header: "Category", render: (m) => m.category?.category_name ?? "—" },
        { key: "price", header: "Price", className: "text-end pc-nowrap", render: (m) => formatMoney(Number(m.default_sale_price)) },
        {
            key: "stock",
            header: "In stock",
            className: "text-end pc-nowrap",
            render: (m) => (
                <>
                    <span className="fw-medium">{formatNumber(Number(m.available_stock ?? 0))}</span> <span className="text-muted fs-12">{m.unit?.abbreviation}</span>
                </>
            ),
        },
        { key: "status", header: "Stock status", render: (m) => <StockBadge stock={Number(m.available_stock ?? 0)} reorder={Number(m.reorder_level)} /> },
        { key: "active", header: "Active", render: (m) => (m.is_active ? <span className="badge badge-soft-success">Active</span> : <span className="badge badge-soft-secondary">Inactive</span>) },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (m) => (
                <RowActions
                    actions={[
                        { label: "Edit medicine", icon: "icon-pencil", tone: "edit", hidden: !canManage, onClick: () => setEditing(m) },
                        { label: "Delete medicine", icon: "icon-trash-2", tone: "danger", hidden: !canManage, onClick: () => setDeleting(m) },
                    ]}
                />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Medicines"
                crumbs={["Pharmacy", "Medicines"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {canManage && (
                            <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                                <i className="icon-circle-plus me-1" />
                                Add Medicine
                            </button>
                        )}
                    </>
                }
            />
            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Name, brand, code or barcode" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">Stock</label>
                            <select className="form-select" value={stock} onChange={(e) => reset(setStock)(e.target.value)}>
                                <option value="">All</option>
                                <option value="ok">In stock</option>
                                <option value="low">Low stock</option>
                                <option value="out">Out of stock</option>
                            </select>
                        </div>
                        <div className="col-lg-2 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <select className="form-select" value={active} onChange={(e) => reset(setActive)(e.target.value)}>
                                <option value="">All</option>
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
                        rowKey={(m) => m.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No medicines found"
                        emptyMessage="Add the medicines your pharmacy stocks."
                        onRowClick={canManage ? (m) => setEditing(m) : undefined}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <MedicineModal target={editing} onClose={() => setEditing(null)} />
            <ConfirmModal
                open={!!deleting}
                title="Delete medicine"
                message={<>Delete <strong>{deleting?.generic_name} {deleting?.strength}</strong>? A medicine that still has stock or has been prescribed cannot be deleted; mark it inactive instead.</>}
                confirmLabel="Delete"
                submitting={remove.isPending}
                onClose={() => setDeleting(null)}
                onConfirm={() => deleting && remove.mutate(deleting.id)}
            />
        </>
    );
};

const MedicineModal = ({ target, onClose }: { target: Medicine | "new" | null; onClose: () => void }) => {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<MedicineInput>(empty());
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [newUnit, setNewUnit] = useState<{ name: string; abbr: string } | null>(null);
    const [newCategory, setNewCategory] = useState<string | null>(null);

    const { data: units = [] } = useQuery({ queryKey: ["medicines", "units"], queryFn: medicinesAdminApi.units, enabled: target !== null });
    const { data: categories = [] } = useQuery({ queryKey: ["medicines", "categories"], queryFn: medicinesAdminApi.categories, enabled: target !== null });

    useEffect(() => {
        setErrors({});
        setNewUnit(null);
        setNewCategory(null);
        if (target === "new" || target === null) setForm(empty());
        else
            setForm({
                generic_name: target.generic_name,
                brand_name: target.brand_name ?? "",
                strength: target.strength ?? "",
                dosage_form: target.dosage_form ?? "",
                medicine_code: target.medicine_code,
                barcode: target.barcode ?? "",
                category_id: target.category_id,
                unit_id: target.unit_id,
                reorder_level: Number(target.reorder_level),
                default_sale_price: Number(target.default_sale_price),
                is_prescription_required: target.is_prescription_required,
                is_active: target.is_active,
            });
    }, [target]);

    const set = <K extends keyof MedicineInput>(k: K, v: MedicineInput[K]) => setForm((f) => ({ ...f, [k]: v }));

    const save = useMutation({
        mutationFn: () => {
            const body = { ...form, brand_name: form.brand_name || undefined, strength: form.strength || undefined, dosage_form: form.dosage_form || undefined, barcode: form.barcode || undefined };
            return target === "new" ? medicinesAdminApi.create(body) : medicinesAdminApi.update((target as Medicine).id, body);
        },
        onSuccess: () => {
            toast.success(target === "new" ? "Medicine added" : "Medicine updated");
            queryClient.invalidateQueries({ queryKey: ["medicines"] });
            queryClient.invalidateQueries({ queryKey: ["inventory"] });
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });

    const addUnit = useMutation({
        mutationFn: () => medicinesAdminApi.addUnit(newUnit!.name, newUnit!.abbr),
        onSuccess: (u) => {
            queryClient.invalidateQueries({ queryKey: ["medicines", "units"] });
            set("unit_id", u.id);
            setNewUnit(null);
        },
        onError: (err) => toast.error(Object.values(fieldErrors(err))[0] ?? errorMessage(err)),
    });
    const addCategory = useMutation({
        mutationFn: () => medicinesAdminApi.addCategory(newCategory!),
        onSuccess: (c) => {
            queryClient.invalidateQueries({ queryKey: ["medicines", "categories"] });
            set("category_id", c.id);
            setNewCategory(null);
        },
        onError: (err) => toast.error(Object.values(fieldErrors(err))[0] ?? errorMessage(err)),
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setErrors({});
        save.mutate();
    };

    return (
        <Modal
            open={target !== null}
            title={target === "new" ? "Add Medicine" : "Edit Medicine"}
            size="lg"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" form="medicine-form" className="btn btn-primary" disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="medicine-form" onSubmit={submit} noValidate>
                <div className="row">
                    <Field label="Generic name" required error={errors.generic_name} className="col-md-6 mb-3">
                        <input className={`form-control${invalid(errors.generic_name)}`} value={form.generic_name} onChange={(e) => set("generic_name", e.target.value)} autoFocus />
                    </Field>
                    <Field label="Brand name" error={errors.brand_name} className="col-md-6 mb-3">
                        <input className="form-control" value={form.brand_name} onChange={(e) => set("brand_name", e.target.value)} />
                    </Field>
                    <Field label="Strength" error={errors.strength} className="col-md-4 mb-3" hint="e.g. 500 mg">
                        <input className="form-control" value={form.strength} onChange={(e) => set("strength", e.target.value)} />
                    </Field>
                    <Field label="Form" error={errors.dosage_form} className="col-md-4 mb-3">
                        <select className="form-select" value={form.dosage_form} onChange={(e) => set("dosage_form", e.target.value)}>
                            {FORMS.map((f) => (
                                <option key={f}>{f}</option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Code" required error={errors.medicine_code} className="col-md-4 mb-3">
                        <input className={`form-control${invalid(errors.medicine_code)}`} value={form.medicine_code} onChange={(e) => set("medicine_code", e.target.value)} />
                    </Field>

                    <Field label="Unit" required error={errors.unit_id} className="col-md-6 mb-3">
                        {newUnit ? (
                            <div className="input-group">
                                <input className="form-control" placeholder="Name (e.g. Tablet)" value={newUnit.name} onChange={(e) => setNewUnit({ ...newUnit, name: e.target.value })} />
                                <input className="form-control" style={{ maxWidth: 90 }} placeholder="Abbr." value={newUnit.abbr} onChange={(e) => setNewUnit({ ...newUnit, abbr: e.target.value })} />
                                <button type="button" className="btn btn-primary" disabled={!newUnit.name || !newUnit.abbr || addUnit.isPending} onClick={() => addUnit.mutate()}>Add</button>
                                <button type="button" className="btn btn-white border" onClick={() => setNewUnit(null)} aria-label="Cancel"><i className="icon-x" /></button>
                            </div>
                        ) : (
                            <div className="input-group">
                                <select className={`form-select${invalid(errors.unit_id)}`} value={form.unit_id} onChange={(e) => set("unit_id", Number(e.target.value))}>
                                    <option value={0}>Select unit…</option>
                                    {units.map((u) => (
                                        <option key={u.id} value={u.id}>{u.unit_name} ({u.abbreviation})</option>
                                    ))}
                                </select>
                                <button type="button" className="btn btn-white border" title="New unit" onClick={() => setNewUnit({ name: "", abbr: "" })}><i className="icon-plus" /></button>
                            </div>
                        )}
                    </Field>
                    <Field label="Category" error={errors.category_id} className="col-md-6 mb-3">
                        {newCategory !== null ? (
                            <div className="input-group">
                                <input className="form-control" placeholder="Category name" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
                                <button type="button" className="btn btn-primary" disabled={!newCategory || addCategory.isPending} onClick={() => addCategory.mutate()}>Add</button>
                                <button type="button" className="btn btn-white border" onClick={() => setNewCategory(null)} aria-label="Cancel"><i className="icon-x" /></button>
                            </div>
                        ) : (
                            <div className="input-group">
                                <select className="form-select" value={form.category_id ?? ""} onChange={(e) => set("category_id", e.target.value ? Number(e.target.value) : null)}>
                                    <option value="">None</option>
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>{c.category_name}</option>
                                    ))}
                                </select>
                                <button type="button" className="btn btn-white border" title="New category" onClick={() => setNewCategory("")}><i className="icon-plus" /></button>
                            </div>
                        )}
                    </Field>

                    <Field label="Selling price" required error={errors.default_sale_price} className="col-md-4 mb-3">
                        <input type="number" min={0} step="0.01" className={`form-control${invalid(errors.default_sale_price)}`} value={form.default_sale_price} placeholder="0.00" onKeyDown={blockSignKeys} onChange={(e) => set("default_sale_price", clampInput(e.target.value))} />
                    </Field>
                    <Field label="Reorder level" required error={errors.reorder_level} className="col-md-4 mb-3" hint="Warn when stock falls to this">
                        <input type="number" min={0} step="any" className={`form-control${invalid(errors.reorder_level)}`} value={form.reorder_level} placeholder="e.g. 20" onKeyDown={blockSignKeys} onChange={(e) => set("reorder_level", clampInput(e.target.value))} />
                    </Field>
                    <Field label="Barcode" error={errors.barcode} className="col-md-4 mb-3">
                        <input className={`form-control${invalid(errors.barcode)}`} value={form.barcode} onChange={(e) => set("barcode", e.target.value)} />
                    </Field>
                    <div className="col-12 d-flex flex-wrap gap-4">
                        <div className="form-check form-switch">
                            <input id="med-rx" className="form-check-input" type="checkbox" checked={form.is_prescription_required} onChange={(e) => set("is_prescription_required", e.target.checked)} />
                            <label className="form-check-label" htmlFor="med-rx">Needs a prescription</label>
                        </div>
                        <div className="form-check form-switch">
                            <input id="med-active" className="form-check-input" type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
                            <label className="form-check-label" htmlFor="med-active">Active (can be prescribed)</label>
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default Medicines;

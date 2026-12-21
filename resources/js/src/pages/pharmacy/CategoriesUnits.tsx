import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import ConfirmModal from "../../components/ui/ConfirmModal";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import RowActions from "../../components/ui/RowActions";
import { usePermission } from "../../hooks/usePermission";
import { medicinesAdminApi } from "../../services/pharmacy";
import { Category, Unit } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";

type Target = { kind: "category"; item: Category | null } | { kind: "unit"; item: Unit | null } | null;

const CategoriesUnits = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage medicines");
    const [target, setTarget] = useState<Target>(null);
    const [deleting, setDeleting] = useState<Target>(null);

    const cats = useQuery({ queryKey: ["medicines", "categories"], queryFn: medicinesAdminApi.categories });
    const units = useQuery({ queryKey: ["medicines", "units"], queryFn: medicinesAdminApi.units });

    const remove = useMutation({
        mutationFn: () => (deleting!.kind === "category" ? medicinesAdminApi.removeCategory(deleting!.item!.id) : medicinesAdminApi.removeUnit(deleting!.item!.id)),
        onSuccess: () => {
            toast.success("Deleted");
            qc.invalidateQueries({ queryKey: ["medicines"] });
            setDeleting(null);
        },
        onError: (err) => {
            toast.error(Object.values(fieldErrors(err))[0] ?? errorMessage(err));
            setDeleting(null);
        },
    });

    const table = (title: string, subtitle: string, loading: boolean, rows: { id: number; cells: string[]; row: Target }[], heads: string[], onAdd: () => void) => (
        <div className="card">
            <div>
                <div className="card-header d-flex align-items-center justify-content-between">
                    <div>
                        <h5 className="card-title mb-0">{title}</h5>
                        <span className="fs-12 text-muted">{subtitle}</span>
                    </div>
                    {canManage && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
                            <i className="icon-plus me-1" />
                            Add
                        </button>
                    )}
                </div>
                <div className="table-responsive">
                    <table className="table mb-0">
                        <thead className="table-light">
                            <tr>
                                {heads.map((h) => <th key={h}>{h}</th>)}
                                <th className="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={heads.length + 1} className="text-center py-4 text-muted">Loading…</td></tr>
                            ) : rows.length === 0 ? (
                                <tr><td colSpan={heads.length + 1} className="text-center py-4 text-muted">Nothing here yet. Use “Add” to create the first one.</td></tr>
                            ) : (
                                rows.map((r) => (
                                    <tr key={r.id}>
                                        {r.cells.map((c, i) => <td key={i} className={i === 0 ? "fw-medium text-dark" : ""}>{c}</td>)}
                                        <td className="text-end">
                                            <RowActions
                                                actions={[
                                                    { label: "Edit", icon: "icon-pencil", tone: "edit", hidden: !canManage, onClick: () => setTarget(r.row) },
                                                    { label: "Delete", icon: "icon-trash-2", tone: "danger", hidden: !canManage, onClick: () => setDeleting(r.row) },
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    const [tab, setTab] = useState<"category" | "unit">("category");
    const name = deleting ? (deleting.kind === "category" ? deleting.item?.category_name : deleting.item?.unit_name) : "";

    return (
        <>
            <PageHeader title="Categories & Units" crumbs={["Pharmacy", "Categories & Units"]} />
            <ul className="nav pc-tabs mb-3" role="tablist">
                <li><button type="button" role="tab" aria-selected={tab === "category"} className={`pc-tab${tab === "category" ? " active" : ""}`} onClick={() => setTab("category")}><i className="icon-layout-grid" />Categories <span className="pc-tab-count">{cats.data?.length ?? 0}</span></button></li>
                <li><button type="button" role="tab" aria-selected={tab === "unit"} className={`pc-tab${tab === "unit" ? " active" : ""}`} onClick={() => setTab("unit")}><i className="icon-ruler" />Units <span className="pc-tab-count">{units.data?.length ?? 0}</span></button></li>
            </ul>
            {tab === "category"
                ? table("Categories", "Group medicines (antibiotics, analgesics…)", cats.isLoading, (cats.data ?? []).map((c) => ({ id: c.id, cells: [c.category_name], row: { kind: "category", item: c } })), ["Category"], () => setTarget({ kind: "category", item: null }))
                : table("Units", "How a medicine is counted (tablet, bottle…)", units.isLoading, (units.data ?? []).map((u) => ({ id: u.id, cells: [u.unit_name, u.abbreviation], row: { kind: "unit", item: u } })), ["Unit", "Abbreviation"], () => setTarget({ kind: "unit", item: null }))}
            <EditModal target={target} onClose={() => setTarget(null)} />
            <ConfirmModal open={!!deleting} title={`Delete ${deleting?.kind ?? ""}`} message={<>Delete <strong>{name}</strong>? It cannot be deleted while medicines still use it.</>} confirmLabel="Delete" submitting={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate()} />
        </>
    );
};

const EditModal = ({ target, onClose }: { target: Target; onClose: () => void }) => {
    const qc = useQueryClient();
    const [name, setName] = useState("");
    const [abbr, setAbbr] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setErrors({});
        if (!target?.item) {
            setName("");
            setAbbr("");
        } else if (target.kind === "category") setName((target.item as Category).category_name);
        else {
            setName((target.item as Unit).unit_name);
            setAbbr((target.item as Unit).abbreviation);
        }
    }, [target]);

    const save = useMutation({
        mutationFn: async (): Promise<unknown> => {
            if (target!.kind === "category") return target!.item ? medicinesAdminApi.updateCategory(target!.item.id, name) : medicinesAdminApi.addCategory(name);
            return target!.item ? medicinesAdminApi.updateUnit(target!.item.id, name, abbr) : medicinesAdminApi.addUnit(name, abbr);
        },
        onSuccess: () => {
            toast.success("Saved");
            qc.invalidateQueries({ queryKey: ["medicines"] });
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });

    const isUnit = target?.kind === "unit";
    const submit = (e: FormEvent) => {
        e.preventDefault();
        setErrors({});
        save.mutate();
    };

    return (
        <Modal
            open={target !== null}
            title={`${target?.item ? "Edit" : "Add"} ${isUnit ? "Unit" : "Category"}`}
            size="sm"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="submit" form="cu-form" className="btn btn-primary" disabled={save.isPending || !name || (isUnit && !abbr)}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="cu-form" onSubmit={submit} noValidate>
                <Field label={isUnit ? "Unit name" : "Category name"} required error={errors.category_name ?? errors.unit_name} className={isUnit ? "mb-3" : "mb-0"}>
                    <input className={`form-control${invalid(errors.category_name ?? errors.unit_name)}`} placeholder={isUnit ? "e.g. Tablet" : "e.g. Antibiotics"} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                </Field>
                {isUnit && (
                    <Field label="Abbreviation" required error={errors.abbreviation} className="mb-0" hint="Shown next to quantities, e.g. tab">
                        <input className={`form-control${invalid(errors.abbreviation)}`} placeholder="e.g. tab" maxLength={15} value={abbr} onChange={(e) => setAbbr(e.target.value)} />
                    </Field>
                )}
            </form>
        </Modal>
    );
};

export default CategoriesUnits;

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { medicineLabel } from "../../components/clinical/labels";
import MedicineSearch from "../../components/pharmacy/MedicineSearch";
import Field, { invalid } from "../../components/reception/Field";
import ReasonModal from "../../components/reception/ReasonModal";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import DatePicker from "../../components/ui/DatePicker";
import DateRangePicker from "../../components/ui/DateRangePicker";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import { useDebounce } from "../../hooks/useDebounce";
import { purchasesApi, suppliersApi } from "../../services/pharmacy";
import { Purchase, PurchaseStatus } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { addDays, formatDate, formatMoney, formatNumber, localDate } from "../../utils/format";
import SearchSelect from "../../components/ui/SearchSelect";

const STATUS: Record<PurchaseStatus, [string, string]> = { draft: ["Draft", "warning"], received: ["Received", "success"], cancelled: ["Cancelled", "danger"] };
export const PurchaseBadge = ({ status }: { status: PurchaseStatus }) => <span className={`badge badge-soft-${STATUS[status][1]}`}>{STATUS[status][0]}</span>;

const Purchases = () => {
    const qc = useQueryClient();
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [from, setFrom] = useState(addDays(today, -90));
    const [to, setTo] = useState(today);
    const [form, setForm] = useState<Purchase | "new" | null>(null);
    const [viewing, setViewing] = useState<number | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["purchases", "list", params], queryFn: () => purchasesApi.list(params), placeholderData: keepPreviousData });
    const reset = <T,>(set: (v: T) => void) => (v: T) => {
        set(v);
        setPage(1);
    };

    const columns: Column<Purchase>[] = [
        { key: "no", header: "Purchase No.", className: "pc-nowrap", render: (p) => <span className="fw-medium text-primary">{p.purchase_number}</span> },
        { key: "date", header: "Date", className: "pc-nowrap", render: (p) => formatDate(p.purchase_date) },
        {
            key: "sup",
            header: "Supplier",
            render: (p) => (
                <div>
                    <span className="fw-medium text-dark">{p.supplier?.supplier_name}</span>
                    {p.supplier_invoice_number && <span className="d-block fs-12 text-muted">Invoice {p.supplier_invoice_number}</span>}
                </div>
            ),
        },
        { key: "items", header: "Items", className: "text-center", render: (p) => p.items_count },
        { key: "total", header: "Total", className: "text-end pc-nowrap", render: (p) => <span className="fw-medium">{formatMoney(Number(p.total_amount))}</span> },
        { key: "status", header: "Status", render: (p) => <PurchaseBadge status={p.status} /> },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (p) => (
                <RowActions
                    actions={[
                        { label: "View purchase", icon: "icon-eye", onClick: () => setViewing(p.id) },
                        { label: "Edit draft", icon: "icon-pencil", tone: "edit", hidden: p.status !== "draft", onClick: () => setForm(p) },
                    ]}
                />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Purchases"
                crumbs={["Pharmacy", "Purchases"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        <button type="button" className="btn btn-primary" onClick={() => setForm("new")}>
                            <i className="icon-circle-plus me-1" />
                            New Purchase
                        </button>
                    </>
                }
            />
            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Purchase no., supplier or invoice" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Date range</label>
                            <DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} />
                        </div>
                        <div className="col-xl-2 col-md-4">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All statuses</option>
                                <option value="draft">Draft</option>
                                <option value="received">Received</option>
                                <option value="cancelled">Cancelled</option>
                            </SearchSelect>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(p) => p.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No purchases found"
                        emptyMessage="Record what you order from a supplier; stock is added when you receive it."
                        onRowClick={(p) => setViewing(p.id)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <PurchaseForm target={form} onClose={() => setForm(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["purchases"] })} />
            <PurchaseDetail id={viewing} onClose={() => setViewing(null)} onEdit={(p) => { setViewing(null); setForm(p); }} />
        </>
    );
};

/* ---------------- create / edit ---------------- */
interface Line {
    medicine_id: number;
    label: string;
    unit: string;
    batch_number: string;
    expiry_date: string;
    quantity: string;
    unit_cost: string;
}

const emptyLine = (): Line => ({ medicine_id: 0, label: "", unit: "", batch_number: "", expiry_date: "", quantity: "", unit_cost: "" });

const PurchaseForm = ({ target, onClose, onSaved }: { target: Purchase | "new" | null; onClose: () => void; onSaved: () => void }) => {
    const [supplier, setSupplier] = useState("");
    const [invoice, setInvoice] = useState("");
    const [date, setDate] = useState(localDate());
    const [discount, setDiscount] = useState("");
    const [tax, setTax] = useState("");
    const [notes, setNotes] = useState("");
    const [lines, setLines] = useState<Line[]>([]);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const suppliers = useQuery({ queryKey: ["suppliers", "options"], queryFn: suppliersApi.options, enabled: target !== null });
    const existing = useQuery({ queryKey: ["purchases", "detail", target !== "new" ? target?.id : null], queryFn: () => purchasesApi.get((target as Purchase).id), enabled: !!target && target !== "new" });

    useEffect(() => {
        setErrors({});
        if (target === "new" || target === null) {
            setSupplier("");
            setInvoice("");
            setDate(localDate());
            setDiscount("");
            setTax("");
            setNotes("");
            setLines(target === "new" ? [emptyLine()] : []);
        }
    }, [target]);
    useEffect(() => {
        const p = existing.data;
        if (!p || target === "new" || target === null) return;
        setSupplier(String(p.supplier_id));
        setInvoice(p.supplier_invoice_number ?? "");
        setDate(p.purchase_date.slice(0, 10));
        setDiscount(Number(p.discount_amount) ? String(Number(p.discount_amount)) : "");
        setTax(Number(p.tax_amount) ? String(Number(p.tax_amount)) : "");
        setNotes(p.notes ?? "");
        setLines((p.items ?? []).map((i) => ({ medicine_id: i.medicine_id, label: i.medicine ? medicineLabel(i.medicine) : "", unit: i.medicine?.unit?.abbreviation ?? "", batch_number: i.batch_number, expiry_date: (i.expiry_date ?? "").slice(0, 10), quantity: String(Number(i.quantity)), unit_cost: String(Number(i.unit_cost)) })));
    }, [existing.data, target]);

    // Editing a field clears its old error message.
    const clearErrors = (...keys: string[]) => setErrors((e) => (keys.some((k) => e[k]) ? Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))) : e));
    const setLine = (i: number, patch: Partial<Line>) => {
        setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
        const field: Record<string, string> = { medicine_id: "medicine_id", batch_number: "batch_number", expiry_date: "expiry_date", quantity: "quantity", unit_cost: "unit_cost" };
        clearErrors("items", ...Object.keys(patch).filter((k) => field[k]).map((k) => `items.${i}.${k}`));
    };
    const subtotal = lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unit_cost || 0), 0);
    const total = subtotal - Math.min(Number(discount || 0), subtotal) + Number(tax || 0);

    // Rows left completely empty are dropped; anything else must be complete.
    const filledLines = lines.filter((l) => l.medicine_id || l.batch_number || l.expiry_date || l.quantity || l.unit_cost);
    const submit = () => {
        const errs: Record<string, string> = {};
        if (!supplier) errs.supplier_id = "Select a supplier.";
        if (!date) errs.purchase_date = "Select the purchase date.";
        if (filledLines.length === 0) errs.items = "Add at least one medicine.";
        filledLines.forEach((l) => {
            const i = lines.indexOf(l);
            if (!l.medicine_id) errs[`items.${i}.medicine_id`] = "Select a medicine.";
            if (!l.batch_number.trim()) errs[`items.${i}.batch_number`] = "Enter the batch number.";
            if (!l.expiry_date) errs[`items.${i}.expiry_date`] = "Select the expiry date.";
            if (!Number(l.quantity)) errs[`items.${i}.quantity`] = "Enter the quantity.";
            if (l.unit_cost === "") errs[`items.${i}.unit_cost`] = "Enter the unit cost.";
        });
        setErrors(errs);
        if (Object.keys(errs).length) {
            toast.error(errs.supplier_id ?? errs.purchase_date ?? errs.items ?? "Please complete the highlighted fields.");
            return;
        }
        if (filledLines.length !== lines.length) setLines(filledLines);
        save.mutate();
    };

    const save = useMutation({
        mutationFn: () => {
            const body = {
                supplier_id: Number(supplier),
                supplier_invoice_number: invoice || undefined,
                purchase_date: date,
                discount_amount: discount || undefined,
                tax_amount: tax || undefined,
                notes: notes || undefined,
                items: filledLines.map((l) => ({ medicine_id: l.medicine_id, batch_number: l.batch_number, expiry_date: l.expiry_date, quantity: l.quantity, unit_cost: l.unit_cost })),
            };
            return target === "new" ? purchasesApi.create(body) : purchasesApi.update((target as Purchase).id, body);
        },
        onSuccess: () => {
            toast.success(target === "new" ? "Purchase saved as draft" : "Purchase updated");
            onSaved();
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
            else toast.error(f.purchase ?? f.items ?? Object.values(f)[0]);
        },
    });

    const editing = target !== null && target !== "new";
    return (
        <Modal
            open={target !== null}
            title={editing ? `Edit ${(target as Purchase).purchase_number}` : "New Purchase"}
            size="xl"
            onClose={onClose}
            footer={
                <>
                    <span className="me-auto fs-14">
                        Total: <strong className="fs-16 text-dark">{formatMoney(total)}</strong>
                    </span>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={submit}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save Draft
                    </button>
                </>
            }
        >
            {editing && existing.isLoading ? (
                <PageLoader />
            ) : (
                <>
                    <div className="pc-form-section">Supplier & invoice</div>
                    <div className="row">
                        <Field label="Supplier" required error={errors.supplier_id} className="col-md-4 mb-3">
                            <SearchSelect className={`form-select${invalid(errors.supplier_id)}`} value={supplier} onChange={(e) => { setSupplier(e.target.value); clearErrors("supplier_id", "supplier_invoice_number"); }}>
                                <option value="">Select supplier…</option>
                                {(suppliers.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.supplier_name}</option>)}
                            </SearchSelect>
                        </Field>
                        <Field label="Purchase date" required error={errors.purchase_date} className="col-md-4 mb-3">
                            <DatePicker max={localDate()} placeholder="Select purchase date" invalid={!!errors.purchase_date} value={date} onChange={setDate} />
                        </Field>
                        <Field label="Supplier invoice no." error={errors.supplier_invoice_number} className="col-md-4 mb-3">
                            <input className="form-control" placeholder="e.g. INV-2026-0042" value={invoice} onChange={(e) => setInvoice(e.target.value)} />
                        </Field>
                    </div>

                    <div className="pc-form-section">Medicines</div>
                    <div className="border rounded mb-3" style={{ overflow: "visible" }}>
                        <table className="table mb-0 align-middle">
                            <thead className="table-light">
                                <tr>
                                    <th style={{ width: 36 }}>#</th>
                                    <th style={{ minWidth: 250 }}>Medicine</th>
                                    <th style={{ width: 140 }}>Batch no.</th>
                                    <th style={{ width: 180 }}>Expiry</th>
                                    <th style={{ width: 110 }}>Quantity</th>
                                    <th style={{ width: 110 }}>Unit cost</th>
                                    <th className="text-end" style={{ width: 100 }}>Line total</th>
                                    <th style={{ width: 40 }} />
                                </tr>
                            </thead>
                            <tbody>
                                {lines.map((l, i) => (
                                    <tr key={i}>
                                        <td className="text-muted">{i + 1}</td>
                                        <td>
                                            {l.medicine_id ? (
                                                <div className="d-flex align-items-center justify-content-between gap-2">
                                                    <span className="fw-medium text-dark">{l.label}</span>
                                                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setLine(i, { medicine_id: 0, label: "", unit: "" })}>Change</button>
                                                </div>
                                            ) : (
                                                <MedicineSearch size="sm" placeholder="Select medicine…" excludeIds={lines.map((x) => x.medicine_id).filter((x) => x > 0)} error={errors[`items.${i}.medicine_id`]} onPick={(m) => setLine(i, { medicine_id: m.id, label: medicineLabel(m), unit: m.unit?.abbreviation ?? "" })} />
                                            )}
                                        </td>
                                        <td>
                                            <input className={`form-control form-control-sm${invalid(errors[`items.${i}.batch_number`])}`} placeholder="Batch no." value={l.batch_number} onChange={(e) => setLine(i, { batch_number: e.target.value })} />
                                            {errors[`items.${i}.batch_number`] && <div className="invalid-feedback d-block">{errors[`items.${i}.batch_number`]}</div>}
                                        </td>
                                        <td>
                                            <DatePicker min={addDays(localDate(), 1)} placeholder="Expiry date" invalid={!!errors[`items.${i}.expiry_date`]} value={l.expiry_date} onChange={(v) => setLine(i, { expiry_date: v })} />
                                            {errors[`items.${i}.expiry_date`] && <div className="invalid-feedback d-block">{errors[`items.${i}.expiry_date`]}</div>}
                                        </td>
                                        <td>
                                            <input type="number" min={1} step="any" className={`form-control form-control-sm text-end${invalid(errors[`items.${i}.quantity`])}`} placeholder="Qty" value={l.quantity} onKeyDown={blockSignKeys} onChange={(e) => setLine(i, { quantity: clampInput(e.target.value, 1) })} />
                                            {errors[`items.${i}.quantity`] && <div className="invalid-feedback d-block">{errors[`items.${i}.quantity`]}</div>}
                                        </td>
                                        <td>
                                            <input type="number" min={0} step="0.01" className={`form-control form-control-sm text-end${invalid(errors[`items.${i}.unit_cost`])}`} placeholder="0.00" value={l.unit_cost} onKeyDown={blockSignKeys} onChange={(e) => setLine(i, { unit_cost: clampInput(e.target.value) })} />
                                            {errors[`items.${i}.unit_cost`] && <div className="invalid-feedback d-block">{errors[`items.${i}.unit_cost`]}</div>}
                                        </td>
                                        <td className="text-end pc-nowrap">{formatMoney(Number(l.quantity || 0) * Number(l.unit_cost || 0))}</td>
                                        <td><button type="button" className="pc-act danger" title="Remove row" aria-label="Remove row" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}><i className="icon-trash-2" /></button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <button type="button" className="pc-add-row" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
                            <i className="icon-circle-plus" />
                            Add another medicine
                        </button>
                    </div>
                    {errors.items && <div className="invalid-feedback d-block mb-3">{errors.items}</div>}
                    <div className="row">
                        <Field label="Notes" className="col-md-6 mb-0">
                            <textarea className="form-control" rows={2} placeholder="Delivery details, remarks (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                        </Field>
                        <Field label="Discount" error={errors.discount_amount} className="col-md-3 mb-0">
                            <input type="number" min={0} step="0.01" className="form-control" placeholder="0.00" value={discount} onKeyDown={blockSignKeys} onChange={(e) => setDiscount(clampInput(e.target.value))} />
                        </Field>
                        <Field label="Tax" error={errors.tax_amount} className="col-md-3 mb-0">
                            <input type="number" min={0} step="0.01" className="form-control" placeholder="0.00" value={tax} onKeyDown={blockSignKeys} onChange={(e) => setTax(clampInput(e.target.value))} />
                        </Field>
                    </div>
                </>
            )}
        </Modal>
    );
};

/* ---------------- detail + receive / cancel ---------------- */
const PurchaseDetail = ({ id, onClose, onEdit }: { id: number | null; onClose: () => void; onEdit: (p: Purchase) => void }) => {
    const qc = useQueryClient();
    const [confirming, setConfirming] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState<string>();
    const { data: p, isLoading, isError, error } = useQuery({ queryKey: ["purchases", "detail", id], queryFn: () => purchasesApi.get(id!), enabled: id !== null });

    const done = () => {
        ["purchases", "inventory", "medicines", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    };
    const receive = useMutation({
        mutationFn: () => purchasesApi.receive(id!),
        onSuccess: () => {
            toast.success("Purchase received — stock updated");
            setConfirming(false);
            done();
        },
        onError: (err) => {
            toast.error(Object.values(fieldErrors(err))[0] ?? errorMessage(err));
            setConfirming(false);
        },
    });
    const cancel = useMutation({
        mutationFn: (reason: string) => purchasesApi.cancel(id!, reason),
        onSuccess: () => {
            toast.success("Purchase cancelled");
            setCancelling(false);
            done();
        },
        onError: (err) => setCancelError(fieldErrors(err).reason ?? errorMessage(err)),
    });

    return (
        <>
            <Modal
                open={id !== null && !confirming && !cancelling}
                title={p ? `Purchase ${p.purchase_number}` : "Purchase"}
                size="lg"
                onClose={onClose}
                footer={
                    <>
                        {p?.status === "draft" && (
                            <>
                                <button type="button" className="btn btn-outline-danger me-auto" onClick={() => { setCancelError(undefined); setCancelling(true); }}>Cancel Purchase</button>
                                <button type="button" className="btn btn-white" onClick={() => onEdit(p)}>Edit</button>
                                <button type="button" className="btn btn-primary" onClick={() => setConfirming(true)}>
                                    <i className="icon-package-check me-1" />
                                    Receive Stock
                                </button>
                            </>
                        )}
                        {p?.status !== "draft" && <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>}
                    </>
                }
            >
                {isLoading ? (
                    <PageLoader />
                ) : isError || !p ? (
                    <p className="text-danger mb-0">{errorMessage(error)}</p>
                ) : (
                    <>
                        <div className="row g-3 fs-14 mb-3">
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Supplier</span><span className="fw-medium text-dark">{p.supplier?.supplier_name}</span></div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Date</span>{formatDate(p.purchase_date)}</div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Status</span><PurchaseBadge status={p.status} /></div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Supplier invoice</span>{p.supplier_invoice_number || "—"}</div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Entered by</span>{p.creator?.name}</div>
                            {p.received_at && <div className="col-sm-4"><span className="d-block fs-12 text-muted">Received</span>{formatDate(p.received_at)} · {p.receiver?.name}</div>}
                        </div>
                        <div className="table-responsive border rounded">
                            <table className="table mb-0">
                                <thead className="table-light">
                                    <tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th className="text-end">Qty</th><th className="text-end">Unit cost</th><th className="text-end">Total</th></tr>
                                </thead>
                                <tbody>
                                    {(p.items ?? []).map((i) => (
                                        <tr key={i.id}>
                                            <td className="fw-medium text-dark">{i.medicine ? medicineLabel(i.medicine) : ""}</td>
                                            <td>{i.batch_number}</td>
                                            <td className="pc-nowrap">{formatDate(i.expiry_date)}</td>
                                            <td className="text-end pc-nowrap">{formatNumber(Number(i.quantity))} {i.medicine?.unit?.abbreviation}</td>
                                            <td className="text-end">{formatMoney(Number(i.unit_cost))}</td>
                                            <td className="text-end">{formatMoney(Number(i.line_total))}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="d-flex justify-content-end mt-3">
                            <table className="fs-14" style={{ minWidth: 240 }}>
                                <tbody>
                                    <tr><td className="text-muted pe-4">Subtotal</td><td className="text-end">{formatMoney(Number(p.subtotal))}</td></tr>
                                    {Number(p.discount_amount) > 0 && <tr><td className="text-muted">Discount</td><td className="text-end">−{formatMoney(Number(p.discount_amount))}</td></tr>}
                                    {Number(p.tax_amount) > 0 && <tr><td className="text-muted">Tax</td><td className="text-end">{formatMoney(Number(p.tax_amount))}</td></tr>}
                                    <tr><td className="fw-bold pt-1">Total</td><td className="fw-bold text-end pt-1">{formatMoney(Number(p.total_amount))}</td></tr>
                                </tbody>
                            </table>
                        </div>
                        {p.notes && <p className="fs-13 text-muted mt-3 mb-0">{p.notes}</p>}
                    </>
                )}
            </Modal>
            <ConfirmModal open={confirming} tone="primary" title="Receive stock" message="Add every line of this purchase to stock now? This creates the batches and cannot be undone." confirmLabel="Receive Stock" submitting={receive.isPending} onClose={() => setConfirming(false)} onConfirm={() => receive.mutate()} />
            <ReasonModal open={cancelling} title="Cancel Purchase" description="The purchase is kept for the records but no stock is added." confirmLabel="Cancel Purchase" submitting={cancel.isPending} error={cancelError} onClose={() => setCancelling(false)} onConfirm={(r) => cancel.mutate(r)} />
        </>
    );
};

export default Purchases;

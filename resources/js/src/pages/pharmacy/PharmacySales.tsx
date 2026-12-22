import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { medicineLabel, stockOf } from "../../components/clinical/labels";
import MedicineSearch from "../../components/pharmacy/MedicineSearch";
import Field, { invalid } from "../../components/reception/Field";
import ReasonModal from "../../components/reception/ReasonModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import DateRangePicker from "../../components/ui/DateRangePicker";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import StatCard from "../../components/ui/StatCard";
import { useOrganization } from "../../contexts/OrganizationContext";
import { useDebounce } from "../../hooks/useDebounce";
import { salesApi } from "../../services/pharmacy";
import { METHOD_LABEL } from "../../types/finance";
import { Sale } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { printSaleReceipt } from "../../utils/receipt";
import { addDays, formatDateTime, formatMoney, formatNumber, localDate } from "../../utils/format";
import SearchSelect from "../../components/ui/SearchSelect";

const SaleBadge = ({ status }: { status: Sale["status"] }) => (status === "completed" ? <span className="badge badge-soft-success">Completed</span> : <span className="badge badge-soft-danger">Cancelled</span>);

const PharmacySales = () => {
    const qc = useQueryClient();
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [from, setFrom] = useState(addDays(today, -30));
    const [to, setTo] = useState(today);
    const [creating, setCreating] = useState(false);
    const [viewing, setViewing] = useState<number | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["sales", "list", params], queryFn: () => salesApi.list(params), placeholderData: keepPreviousData });
    const reset = <T,>(set: (v: T) => void) => (v: T) => {
        set(v);
        setPage(1);
    };

    const rows = data?.data ?? [];
    const revenue = rows.filter((s) => s.status === "completed").reduce((t, s) => t + Number(s.total_amount), 0);

    const columns: Column<Sale>[] = [
        { key: "no", header: "Sale No.", className: "pc-nowrap", render: (s) => <span className="fw-medium text-primary">{s.sale_number}</span> },
        { key: "date", header: "Date & Time", className: "pc-nowrap", render: (s) => formatDateTime(s.sale_at) },
        { key: "cust", header: "Customer", render: (s) => s.patient?.full_name ?? s.customer_name ?? <span className="text-muted">Walk-in</span> },
        { key: "items", header: "Lines", className: "text-center", render: (s) => s.items_count },
        { key: "total", header: "Total", className: "text-end pc-nowrap", render: (s) => <span className="fw-medium">{formatMoney(Number(s.total_amount))}</span> },
        { key: "by", header: "Sold by", render: (s) => s.creator?.name },
        { key: "status", header: "Status", render: (s) => <SaleBadge status={s.status} /> },
        { key: "actions", header: "Actions", className: "text-end", render: (s) => <RowActions actions={[{ label: "View sale", icon: "icon-eye", onClick: () => setViewing(s.id) }]} /> },
    ];

    return (
        <>
            <PageHeader
                title="Pharmacy Sales"
                crumbs={["Pharmacy", "Pharmacy Sales"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                            <i className="icon-shopping-bag me-1" />
                            New Sale
                        </button>
                    </>
                }
            />
            <div className="row">
                <div className="col-md-4 d-flex"><StatCard label="Sales (this page)" value={rows.filter((s) => s.status === "completed").length} icon="icon-shopping-bag" tone="primary" hint="Completed" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Revenue (this page)" value={formatMoney(revenue)} icon="icon-wallet" tone="success" hint="Completed sales only" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Total Records" value={data?.total ?? 0} icon="icon-receipt" tone="info" hint="In the selected range" /></div>
            </div>
            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Sale no. or customer" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Date range</label>
                            <DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} />
                        </div>
                        <div className="col-xl-2 col-md-4">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </SearchSelect>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={rows}
                        rowKey={(s) => s.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No sales yet"
                        emptyMessage="Walk-in sales of over-the-counter medicines appear here."
                        onRowClick={(s) => setViewing(s.id)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <SaleForm open={creating} onClose={() => setCreating(false)} onSaved={(id) => { qc.invalidateQueries({ queryKey: ["sales"] }); ["inventory", "medicines", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); setViewing(id); }} />
            <SaleDetail id={viewing} onClose={() => setViewing(null)} />
        </>
    );
};

interface Line {
    medicine_id: number;
    label: string;
    unit: string;
    stock: number;
    quantity: string;
}

const emptyLine = (): Line => ({ medicine_id: 0, label: "", unit: "", stock: 0, quantity: "1" });

const SaleForm = ({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (id: number) => void }) => {
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [discount, setDiscount] = useState("");
    const [method, setMethod] = useState("cash");
    const [lines, setLines] = useState<Line[]>([]);
    const [prices, setPrices] = useState<Record<number, number>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (open) {
            setName("");
            setPhone("");
            setDiscount("");
            setMethod("cash");
            setLines([emptyLine()]);
            setErrors({});
        }
    }, [open]);

    const setQty = (i: number, quantity: string) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, quantity: clampInput(quantity, 1, l.stock) } : l)));
    const subtotal = lines.reduce((s, l) => s + Number(l.quantity || 0) * (prices[l.medicine_id] ?? 0), 0);
    const total = subtotal - Math.min(Number(discount || 0), subtotal);

    const save = useMutation({
        mutationFn: () => salesApi.create({ customer_name: name || undefined, customer_phone: phone || undefined, discount_amount: discount || undefined, payment_method: method, items: lines.filter((l) => l.medicine_id).map((l) => ({ medicine_id: l.medicine_id, quantity: l.quantity })) }),
        onSuccess: (sale) => {
            toast.success("Sale completed");
            onClose();
            onSaved(sale.id);
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            const first = Object.values(f)[0];
            toast.error(first ?? errorMessage(err));
        },
    });

    return (
        <Modal
            open={open}
            title="New Sale"
            size="lg"
            onClose={onClose}
            footer={
                <>
                    <span className="me-auto fs-14">Total: <strong className="fs-16 text-dark">{formatMoney(total)}</strong></span>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending || lines.some((l) => !l.medicine_id || !Number(l.quantity))} onClick={() => { setErrors({}); save.mutate(); }}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Complete Sale
                    </button>
                </>
            }
        >
            <div className="pc-form-section">Customer (optional)</div>
            <div className="row">
                <Field label="Name" className="col-md-6 mb-3" error={errors.customer_name}>
                    <input className="form-control" placeholder="Customer name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Phone" className="col-md-6 mb-3" error={errors.customer_phone}>
                    <input type="tel" className={`form-control${invalid(errors.customer_phone)}`} placeholder="e.g. +252 61 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
            </div>

            <div className="pc-form-section">Medicines</div>
            <div className="border rounded mb-3" style={{ overflow: "visible" }}>
                <table className="table mb-0 align-middle">
                    <thead className="table-light">
                        <tr><th style={{ width: 36 }}>#</th><th style={{ minWidth: 250 }}>Medicine</th><th className="text-end">In stock</th><th style={{ width: 130 }}>Quantity</th><th className="text-end">Price</th><th className="text-end">Total</th><th style={{ width: 40 }} /></tr>
                    </thead>
                    <tbody>
                        {lines.map((l, i) => {
                            const err = errors[`items.${i}.quantity`] ?? errors[`items.${i}.medicine_id`];
                            return (
                                <tr key={i}>
                                    <td className="text-muted">{i + 1}</td>
                                    <td>
                                        {l.medicine_id ? (
                                            <div className="d-flex align-items-center justify-content-between gap-2">
                                                <span className="fw-medium text-dark">{l.label}</span>
                                                <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setLines((ls) => ls.map((x, k) => (k === i ? emptyLine() : x)))}>Change</button>
                                            </div>
                                        ) : (
                                            <MedicineSearch
                                                size="sm"
                                                disableOutOfStock
                                                excludeIds={lines.map((x) => x.medicine_id).filter((x) => x > 0)}
                                                placeholder="Select medicine…"
                                                onPick={(m) => {
                                                    if (lines.some((x) => x.medicine_id === m.id)) return toast.error("That medicine is already on the sale.");
                                                    setPrices((p) => ({ ...p, [m.id]: Number(m.default_sale_price ?? 0) }));
                                                    setLines((ls) => ls.map((x, k) => (k === i ? { medicine_id: m.id, label: medicineLabel(m), unit: m.unit?.abbreviation ?? "", stock: stockOf(m), quantity: "1" } : x)));
                                                }}
                                            />
                                        )}
                                        {err && <div className="invalid-feedback d-block fw-normal">{err}</div>}
                                    </td>
                                    <td className="text-end pc-nowrap">{l.medicine_id ? `${formatNumber(l.stock)} ${l.unit}` : "—"}</td>
                                    <td><input type="number" min={1} onKeyDown={blockSignKeys} max={l.stock || undefined} step="any" disabled={!l.medicine_id} className={`form-control form-control-sm text-end${invalid(err)}`} placeholder="Qty" value={l.quantity} onChange={(e) => setQty(i, e.target.value)} /></td>
                                    <td className="text-end pc-nowrap">{l.medicine_id ? formatMoney(prices[l.medicine_id] ?? 0) : "—"}</td>
                                    <td className="text-end pc-nowrap">{formatMoney(Number(l.quantity || 0) * (prices[l.medicine_id] ?? 0))}</td>
                                    <td><button type="button" className="pc-act danger" title="Remove row" aria-label="Remove row" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}><i className="icon-trash-2" /></button></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <button type="button" className="pc-add-row" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
                    <i className="icon-circle-plus" />
                    Add another medicine
                </button>
            </div>
            <p className="fs-12 text-muted mb-3">Only medicines that do not need a prescription can be sold here.</p>
            <div className="row">
                <Field label="Payment method" className="col-md-4 mb-0">
                    <SearchSelect className="form-select" value={method} onChange={(e) => setMethod(e.target.value)}>
                        {Object.entries(METHOD_LABEL).filter(([k]) => k !== "insurance").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </SearchSelect>
                </Field>
                <Field label="Discount" className="col-md-4 mb-0">
                    <input type="number" min={0} step="0.01" className="form-control" placeholder="0.00" value={discount} onKeyDown={blockSignKeys} onChange={(e) => setDiscount(clampInput(e.target.value))} />
                </Field>
            </div>
        </Modal>
    );
};

const SaleDetail = ({ id, onClose }: { id: number | null; onClose: () => void }) => {
    const { organization } = useOrganization();
    const qc = useQueryClient();
    const [cancelling, setCancelling] = useState(false);
    const [err, setErr] = useState<string>();
    const { data: s, isLoading, isError, error } = useQuery({ queryKey: ["sales", "detail", id], queryFn: () => salesApi.get(id!), enabled: id !== null });

    const cancel = useMutation({
        mutationFn: (reason: string) => salesApi.cancel(id!, reason),
        onSuccess: () => {
            toast.success("Sale cancelled — stock returned");
            setCancelling(false);
            ["sales", "inventory", "medicines", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
        },
        onError: (e) => setErr(fieldErrors(e).reason ?? errorMessage(e)),
    });

    return (
        <>
            <Modal
                open={id !== null && !cancelling}
                title={s ? `Sale ${s.sale_number}` : "Sale"}
                size="lg"
                onClose={onClose}
                footer={
                    <>
                        {s && <button type="button" className="btn btn-outline-primary" onClick={() => printSaleReceipt(s, organization?.name || undefined)}><i className="icon-printer me-1" />Print receipt</button>}
                        {s?.status === "completed" && <button type="button" className="btn btn-outline-danger me-auto" onClick={() => { setErr(undefined); setCancelling(true); }}>Cancel Sale</button>}
                        <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
                    </>
                }
            >
                {isLoading ? <PageLoader /> : isError || !s ? <p className="text-danger mb-0">{errorMessage(error)}</p> : (
                    <>
                        <div className="row g-3 fs-14 mb-3">
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Customer</span>{s.patient?.full_name ?? s.customer_name ?? "Walk-in"}{s.customer_phone && <span className="d-block fs-12 text-muted">{s.customer_phone}</span>}</div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Date</span>{formatDateTime(s.sale_at)}</div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Status</span><SaleBadge status={s.status} /></div>
                        </div>
                        <div className="table-responsive border rounded">
                            <table className="table mb-0">
                                <thead className="table-light"><tr><th>Medicine</th><th>Batch</th><th className="text-end">Qty</th><th className="text-end">Price</th><th className="text-end">Total</th></tr></thead>
                                <tbody>
                                    {(s.items ?? []).map((i) => (
                                        <tr key={i.id}>
                                            <td className="fw-medium text-dark">{medicineLabel(i.medicine)}</td>
                                            <td>{i.batch?.batch_number}</td>
                                            <td className="text-end pc-nowrap">{formatNumber(Number(i.quantity))} {i.medicine.unit?.abbreviation}</td>
                                            <td className="text-end">{formatMoney(Number(i.unit_price))}</td>
                                            <td className="text-end">{formatMoney(Number(i.line_total))}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="d-flex justify-content-end mt-3">
                            <table className="fs-14" style={{ minWidth: 220 }}>
                                <tbody>
                                    <tr><td className="text-muted pe-4">Subtotal</td><td className="text-end">{formatMoney(Number(s.subtotal))}</td></tr>
                                    {Number(s.discount_amount) > 0 && <tr><td className="text-muted">Discount</td><td className="text-end">−{formatMoney(Number(s.discount_amount))}</td></tr>}
                                    <tr><td className="fw-bold pt-1">Total</td><td className="fw-bold text-end pt-1">{formatMoney(Number(s.total_amount))}</td></tr>
                                </tbody>
                            </table>
                        </div>
                        {s.notes && <p className="fs-13 text-muted mt-3 mb-0">{s.notes}</p>}
                    </>
                )}
            </Modal>
            <ReasonModal open={cancelling} title="Cancel Sale" description="The stock is put back into the batches it was taken from." confirmLabel="Cancel Sale" submitting={cancel.isPending} error={err} onClose={() => setCancelling(false)} onConfirm={(r) => cancel.mutate(r)} />
        </>
    );
};

export default PharmacySales;

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { medicineLabel } from "../../components/clinical/labels";
import LookupInput from "../../components/clinical/LookupInput";
import Field, { invalid } from "../../components/reception/Field";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import StatCard from "../../components/ui/StatCard";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { medicinesApi } from "../../services/clinical";
import { inventoryApi } from "../../services/pharmacy";
import { Batch } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { formatDate, formatMoney, formatNumber, localDate } from "../../utils/format";
import DatePicker from "../../components/ui/DatePicker";

const daysTo = (d: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000) : null);

const ExpiryBadge = ({ date }: { date: string | null }) => {
    const d = daysTo(date);
    if (d === null) return <span className="text-muted">No expiry</span>;
    if (d < 0) return <span className="badge badge-soft-danger">Expired</span>;
    if (d <= 90) return <span className="badge badge-soft-warning">{d} days left</span>;
    return <span className="text-muted fs-13">{formatDate(date)}</span>;
};

const Inventory = () => {
    const { hasPermission } = usePermission();
    const canReceive = hasPermission("manage purchases");
    const canAdjust = hasPermission("adjust stock");

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("in_stock");
    const [receiving, setReceiving] = useState(false);
    const [adjusting, setAdjusting] = useState<Batch | null>(null);
    const q = useDebounce(search.trim());

    const summary = useQuery({ queryKey: ["inventory", "summary"], queryFn: inventoryApi.summary, refetchInterval: 60_000 });
    const params = { page, per_page: 15, q, filter };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["inventory", "batches", params],
        queryFn: () => inventoryApi.batches(params),
        placeholderData: keepPreviousData,
    });
    const s = summary.data;

    const columns: Column<Batch>[] = [
        {
            key: "med",
            header: "Medicine",
            render: (b) => (
                <div>
                    <span className="fw-medium text-dark">{b.medicine ? medicineLabel(b.medicine) : "—"}</span>
                    <span className="d-block fs-12 text-muted">{b.medicine?.medicine_code}</span>
                </div>
            ),
        },
        { key: "batch", header: "Batch", className: "pc-nowrap", render: (b) => b.batch_number },
        { key: "exp", header: "Expiry", className: "pc-nowrap", render: (b) => <ExpiryBadge date={b.expiry_date} /> },
        { key: "qty", header: "On hand", className: "text-end pc-nowrap", render: (b) => <span className="fw-medium">{formatNumber(Number(b.quantity_on_hand))} <span className="text-muted fs-12">{b.medicine?.unit?.abbreviation}</span></span> },
        { key: "recv", header: "Received", className: "text-end pc-nowrap", render: (b) => formatNumber(Number(b.quantity_received)) },
        { key: "cost", header: "Unit cost", className: "text-end pc-nowrap", render: (b) => formatMoney(Number(b.unit_cost)) },
        {
            key: "act",
            header: "",
            className: "text-end",
            render: (b) =>
                canAdjust && (
                    <button type="button" className="btn btn-sm btn-outline-light border" onClick={(e) => { e.stopPropagation(); setAdjusting(b); }}>
                        Adjust
                    </button>
                ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Inventory"
                crumbs={["Pharmacy", "Inventory"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => { refetch(); summary.refetch(); }} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {canReceive && (
                            <button type="button" className="btn btn-primary" onClick={() => setReceiving(true)}>
                                <i className="icon-package-plus me-1" />
                                Receive Stock
                            </button>
                        )}
                    </>
                }
            />

            <div className="row">
                <div className="col-xl-3 col-md-6 d-flex"><StatCard label="Stock Value" value={formatMoney(s?.stock_value ?? 0)} icon="icon-wallet" tone="primary" hint="At purchase cost" /></div>
                <div className="col-xl-3 col-md-6 d-flex"><StatCard label="Low Stock" value={s?.low_stock ?? 0} icon="icon-triangle-alert" tone="warning" hint="At or below reorder level" /></div>
                <div className="col-xl-3 col-md-6 d-flex"><StatCard label="Out of Stock" value={s?.out_of_stock ?? 0} icon="icon-package-x" tone="danger" hint={`of ${s?.medicines ?? 0} active medicines`} /></div>
                <div className="col-xl-3 col-md-6 d-flex"><StatCard label="Expiring in 90 Days" value={s?.expiring_90_days ?? 0} icon="icon-hourglass" tone="orange" hint={s?.expired_with_stock ? `${s.expired_with_stock} expired with stock` : "Batches with stock"} /></div>
            </div>

            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-7">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Medicine or batch number" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-5">
                            <label className="form-label fs-13 mb-1">Show</label>
                            <select className="form-select" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
                                <option value="in_stock">Batches in stock</option>
                                <option value="expiring">Expiring in 90 days</option>
                                <option value="expired">Expired (still on hand)</option>
                                <option value="empty">Used up</option>
                            </select>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(b) => b.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No batches here"
                        emptyMessage={filter === "in_stock" ? "Receive stock to add the first batch." : "Nothing matches this view."}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>

            <ReceiveModal open={receiving} onClose={() => setReceiving(false)} />
            <AdjustModal batch={adjusting} onClose={() => setAdjusting(null)} />
        </>
    );
};

const invalidateStock = (qc: ReturnType<typeof useQueryClient>) => {
    ["inventory", "medicines", "pharmacy", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
};

const ReceiveModal = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
    const qc = useQueryClient();
    const blank = { batch_number: "", manufacture_date: "", expiry_date: "", quantity: "", unit_cost: "", notes: "" };
    const [medicine, setMedicine] = useState<{ id: number; label: string; unit?: string } | null>(null);
    const [f, setF] = useState(blank);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (open) {
            setMedicine(null);
            setF(blank);
            setErrors({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const save = useMutation({
        mutationFn: () =>
            inventoryApi.receive({
                medicine_id: medicine!.id,
                batch_number: f.batch_number,
                manufacture_date: f.manufacture_date || undefined,
                expiry_date: f.expiry_date,
                quantity: f.quantity,
                unit_cost: f.unit_cost,
                notes: f.notes || undefined,
            }),
        onSuccess: () => {
            toast.success("Stock received");
            invalidateStock(qc);
            onClose();
        },
        onError: (err) => {
            const fe = fieldErrors(err);
            setErrors(fe);
            if (!Object.keys(fe).length) toast.error(errorMessage(err));
        },
    });

    const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
    const submit = (e: FormEvent) => {
        e.preventDefault();
        setErrors(medicine ? {} : { medicine_id: "Choose the medicine" });
        if (medicine) save.mutate();
    };

    return (
        <Modal
            open={open}
            title="Receive Stock"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="submit" form="receive-form" className="btn btn-primary" disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Receive
                    </button>
                </>
            }
        >
            <form id="receive-form" onSubmit={submit} noValidate>
                <Field label="Medicine" required error={errors.medicine_id}>
                    {medicine ? (
                        <div className="d-flex align-items-center justify-content-between border rounded px-3 py-2">
                            <span className="fw-medium text-dark">{medicine.label}</span>
                            <button type="button" className="btn btn-sm btn-link" onClick={() => setMedicine(null)}>Change</button>
                        </div>
                    ) : (
                        <LookupInput
                            queryKey="medicine"
                            fetcher={medicinesApi.lookup}
                            itemKey={(m) => m.id}
                            minLength={1}
                            placeholder="Search medicine by name or code"
                            error={errors.medicine_id}
                            renderItem={(m) => <span>{medicineLabel(m)} <span className="text-muted fs-12">{m.medicine_code}</span></span>}
                            onPick={(m) => setMedicine({ id: m.id, label: medicineLabel(m) })}
                        />
                    )}
                </Field>
                <div className="row">
                    <Field label="Batch number" required error={errors.batch_number} className="col-md-6 mb-3">
                        <input className={`form-control${invalid(errors.batch_number)}`} value={f.batch_number} onChange={set("batch_number")} />
                    </Field>
                    <Field label="Expiry date" required error={errors.expiry_date} className="col-md-6 mb-3">
                        <DatePicker min={localDate()} placeholder="Select expiry date" invalid={!!errors.expiry_date} value={f.expiry_date} onChange={(v) => setF((s) => ({ ...s, expiry_date: v }))} />
                    </Field>
                    <Field label="Quantity" required error={errors.quantity} className="col-md-6 mb-3">
                        <input type="number" min={1} step="any" placeholder="e.g. 100" className={`form-control${invalid(errors.quantity)}`} value={f.quantity} onKeyDown={blockSignKeys} onChange={(e) => setF((s) => ({ ...s, quantity: clampInput(e.target.value, 1) }))} />
                    </Field>
                    <Field label="Unit cost" required error={errors.unit_cost} className="col-md-6 mb-3">
                        <input type="number" min={0} step="0.01" placeholder="0.00" className={`form-control${invalid(errors.unit_cost)}`} value={f.unit_cost} onKeyDown={blockSignKeys} onChange={(e) => setF((s) => ({ ...s, unit_cost: clampInput(e.target.value) }))} />
                    </Field>
                    <Field label="Manufacture date" error={errors.manufacture_date} className="col-md-6 mb-3">
                        <DatePicker max={localDate()} clearable placeholder="Select manufacture date" invalid={!!errors.manufacture_date} value={f.manufacture_date} onChange={(v) => setF((s) => ({ ...s, manufacture_date: v }))} />
                    </Field>
                    <Field label="Note" error={errors.notes} className="col-md-6 mb-3" hint="Supplier, invoice no., …">
                        <input className="form-control" value={f.notes} maxLength={255} onChange={set("notes")} />
                    </Field>
                </div>
            </form>
        </Modal>
    );
};

const AdjustModal = ({ batch, onClose }: { batch: Batch | null; onClose: () => void }) => {
    const qc = useQueryClient();
    const [type, setType] = useState("adjustment_out");
    const [quantity, setQuantity] = useState("");
    const [reason, setReason] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setType("adjustment_out");
        setQuantity("");
        setReason("");
        setErrors({});
    }, [batch]);

    const save = useMutation({
        mutationFn: () => inventoryApi.adjust(batch!.id, { quantity: Number(quantity), type, reason }),
        onSuccess: () => {
            toast.success("Stock updated");
            invalidateStock(qc);
            onClose();
        },
        onError: (err) => {
            const fe = fieldErrors(err);
            setErrors(fe);
            if (!Object.keys(fe).length) toast.error(errorMessage(err));
        },
    });

    return (
        <Modal
            open={batch !== null}
            title="Adjust Stock"
            size="sm"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending || !quantity || !reason} onClick={() => save.mutate()}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            {batch && (
                <>
                    <p className="fs-13 mb-3">
                        <span className="fw-medium text-dark">{batch.medicine ? medicineLabel(batch.medicine) : ""}</span>
                        <span className="d-block text-muted">Batch {batch.batch_number} · {formatNumber(Number(batch.quantity_on_hand))} on hand</span>
                    </p>
                    <Field label="Reason" required>
                        <select className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                            <option value="adjustment_out">Remove — damaged / lost / count correction</option>
                            <option value="expired_out">Remove — expired</option>
                            <option value="adjustment_in">Add — count correction</option>
                        </select>
                    </Field>
                    <Field label="Quantity" required error={errors.quantity}>
                        <input type="number" min={1} step="any" placeholder="Quantity" className={`form-control${invalid(errors.quantity)}`} value={quantity} onKeyDown={blockSignKeys} onChange={(e) => setQuantity(clampInput(e.target.value, 1))} />
                    </Field>
                    <Field label="Note" required error={errors.reason} className="mb-0">
                        <input className={`form-control${invalid(errors.reason)}`} value={reason} maxLength={255} placeholder="Why is this needed?" onChange={(e) => setReason(e.target.value)} />
                    </Field>
                </>
            )}
        </Modal>
    );
};

export default Inventory;

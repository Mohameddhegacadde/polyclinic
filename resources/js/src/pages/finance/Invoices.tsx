import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import PatientPicker from "../../components/reception/PatientPicker";
import Field, { invalid } from "../../components/reception/Field";
import PaymentModal from "../../components/finance/PaymentModal";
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
import { usePermission } from "../../hooks/usePermission";
import { invoicesApi } from "../../services/finance";
import { BillableVisit, DraftLine, Invoice, METHOD_LABEL, TYPE_LABEL } from "../../types/finance";
import { PatientSummary } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatDate, formatDateTime, formatMoney, formatNumber, localDate } from "../../utils/format";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { printInvoice, printPayment } from "../../utils/receipt";
import SearchSelect from "../../components/ui/SearchSelect";

export const InvoiceBadge = ({ status }: { status: Invoice["status"] }) => {
    const map = { issued: ["badge-soft-warning", "Unpaid"], partially_paid: ["badge-soft-info", "Partly paid"], paid: ["badge-soft-success", "Paid"], void: ["badge-soft-danger", "Void"] } as const;
    const [cls, label] = map[status];
    return <span className={`badge ${cls}`}>{label}</span>;
};

const Invoices = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage invoices");
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [type, setType] = useState("");
    const [from, setFrom] = useState(addDays(today, -30));
    const [to, setTo] = useState(today);
    const [creating, setCreating] = useState(false);
    const [viewing, setViewing] = useState<number | null>(null);
    const [paying, setPaying] = useState<Invoice | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status, type, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["invoices", "list", params], queryFn: () => invoicesApi.list(params), placeholderData: keepPreviousData });
    const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
    const rows = data?.data ?? [];
    const due = rows.reduce((t, i) => t + (i.status === "void" ? 0 : i.balance), 0);

    const columns: Column<Invoice>[] = [
        { key: "no", header: "Invoice", className: "pc-nowrap", render: (i) => <span className="fw-medium text-primary">{i.invoice_number}</span> },
        { key: "date", header: "Date", className: "pc-nowrap", render: (i) => formatDateTime(i.issued_at) },
        { key: "pt", header: "Patient", render: (i) => i.patient ? <div><span className="fw-medium text-dark">{i.patient.full_name}</span><span className="d-block fs-12 text-muted">{i.patient.patient_number}</span></div> : <span className="text-muted">Walk-in</span> },
        { key: "type", header: "Type", render: (i) => TYPE_LABEL[i.invoice_type] ?? i.invoice_type },
        { key: "total", header: "Total", className: "text-end pc-nowrap", render: (i) => formatMoney(Number(i.total_amount)) },
        { key: "bal", header: "Balance", className: "text-end pc-nowrap", render: (i) => <span className={i.balance > 0 ? "fw-medium text-danger" : "text-muted"}>{formatMoney(i.balance)}</span> },
        { key: "status", header: "Status", render: (i) => <InvoiceBadge status={i.status} /> },
        {
            key: "actions", header: "Actions", className: "text-end",
            render: (i) => (
                <RowActions actions={[
                    { label: "View invoice", icon: "icon-eye", onClick: () => setViewing(i.id) },
                    { label: "Record payment", icon: "icon-wallet", tone: "edit", hidden: i.balance <= 0 || i.status === "void" || !hasPermission("record payments"), onClick: () => setPaying(i) },
                ]} />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Invoices"
                crumbs={["Finance", "Invoices"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh"><i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} /></button>
                        {canManage && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><i className="icon-circle-plus me-1" />New Invoice</button>}
                    </>
                }
            />
            <div className="row">
                <div className="col-md-4 d-flex"><StatCard label="Invoices (this page)" value={rows.length} icon="icon-receipt" tone="primary" hint="In the selected range" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Outstanding (this page)" value={formatMoney(due)} icon="icon-hand-coins" tone="danger" hint="Unpaid balance" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Total Records" value={data?.total ?? 0} icon="icon-file-text" tone="info" hint="Matching your filters" /></div>
            </div>
            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative"><span className="input-icon-addon"><i className="icon-search" /></span><input type="search" className="form-control" placeholder="Invoice no. or patient" value={search} onChange={(e) => reset(setSearch)(e.target.value)} /></div>
                        </div>
                        <div className="col-xl-4 col-md-6"><label className="form-label fs-13 mb-1">Date range</label><DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} /></div>
                        <div className="col-xl-2 col-md-3">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}><option value="">All</option><option value="issued">Unpaid</option><option value="partially_paid">Partly paid</option><option value="paid">Paid</option><option value="void">Void</option></SearchSelect>
                        </div>
                        <div className="col-xl-2 col-md-3">
                            <label className="form-label fs-13 mb-1">Type</label>
                            <SearchSelect className="form-select" value={type} onChange={(e) => reset(setType)(e.target.value)}><option value="">All</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SearchSelect>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable columns={columns} rows={rows} rowKey={(i) => i.id} loading={isLoading} error={isError ? errorMessage(error) : null} emptyTitle="No invoices yet" emptyMessage="Bill a visit or add a custom invoice to get started." onRowClick={(i) => setViewing(i.id)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />} />
                </div>
            </div>
            <InvoiceForm open={creating} onClose={() => setCreating(false)} onSaved={(id) => { ["invoices", "finance"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); setViewing(id); }} />
            <InvoiceDetail id={viewing} onClose={() => setViewing(null)} onPay={setPaying} />
            <PaymentModal invoice={paying} onClose={() => setPaying(null)} />
        </>
    );
};

interface Line extends Omit<DraftLine, "quantity" | "unit_price"> { quantity: string; unit_price: string }
const emptyLine = (): Line => ({ item_type: "other", description: "", quantity: "1", unit_price: "" });

const InvoiceForm = ({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (id: number) => void }) => {
    const [mode, setMode] = useState<"visit" | "other">("visit");
    const [visit, setVisit] = useState<BillableVisit | null>(null);
    const [vq, setVq] = useState("");
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const [lines, setLines] = useState<Line[]>([emptyLine()]);
    const [dispensing, setDispensing] = useState<number[]>([]);
    const [discount, setDiscount] = useState("");
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    const dq = useDebounce(vq.trim(), 300);

    useEffect(() => {
        if (open) { setMode("visit"); setVisit(null); setVq(""); setPatient(null); setLines([emptyLine()]); setDispensing([]); setDiscount(""); setNotes(""); setErrors({}); }
    }, [open]);

    const visits = useQuery({ queryKey: ["invoices", "billable", dq], queryFn: () => invoicesApi.billableVisits(dq), enabled: open && mode === "visit" && !visit });

    const pickVisit = async (v: BillableVisit) => {
        setVisit(v);
        try {
            const d = await invoicesApi.visitDraft(v.id);
            setLines(d.lines.length ? d.lines.map((l) => ({ ...l, quantity: String(l.quantity), unit_price: String(l.unit_price) })) : [emptyLine()]);
            setDispensing(d.dispensing_ids);
        } catch (e) { toast.error(errorMessage(e)); }
    };
    const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
    const subtotal = lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unit_price || 0), 0);
    const total = subtotal - Math.min(Number(discount || 0), subtotal);
    const valid = lines.length > 0 && lines.every((l) => l.description.trim() && Number(l.quantity) > 0 && l.unit_price !== "") && (mode === "other" || visit);

    const save = useMutation({
        mutationFn: () => invoicesApi.create({
            patient_id: mode === "other" ? patient?.id ?? null : visit?.patient.id, visit_id: mode === "visit" ? visit?.id : null,
            invoice_type: mode === "visit" ? "visit" : "other", discount_amount: discount || undefined, notes: notes || undefined,
            items: lines.map((l) => ({ ...l, medicine_id: l.medicine_id ?? undefined, dispensing_id: l.dispensing_id ?? undefined })),
        }),
        onSuccess: (inv) => { toast.success(`Invoice ${inv.invoice_number} created`); onClose(); onSaved(inv.id); },
        onError: (e) => { const f = fieldErrors(e); setErrors(f); toast.error(Object.values(f)[0] ?? errorMessage(e)); },
    });

    return (
        <Modal
            open={open}
            title="New Invoice"
            size="lg"
            onClose={onClose}
            footer={<><span className="me-auto fs-14">Total: <strong className="fs-16 text-dark">{formatMoney(total)}</strong></span><button type="button" className="btn btn-white" onClick={onClose}>Cancel</button><button type="button" className="btn btn-primary" disabled={save.isPending || !valid} onClick={() => { setErrors({}); save.mutate(); }}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Create invoice</button></>}
        >
            <ul className="nav pc-tabs mb-3">
                <li><button type="button" className={`pc-tab${mode === "visit" ? " active" : ""}`} onClick={() => setMode("visit")}><i className="icon-clipboard-list" />Bill a visit</button></li>
                <li><button type="button" className={`pc-tab${mode === "other" ? " active" : ""}`} onClick={() => setMode("other")}><i className="icon-file-text" />Custom invoice</button></li>
            </ul>

            {mode === "visit" ? (
                <>
                    <div className="pc-form-section">Visit</div>
                    {visit ? (
                        <div className="d-flex align-items-center justify-content-between bg-light rounded p-3 mb-3">
                            <div><b className="text-dark">{visit.patient.full_name}</b><span className="d-block fs-12 text-muted">{visit.patient.patient_number} · {visit.visit_number} · {formatDate(visit.visit_at)}</span></div>
                            <button type="button" className="btn btn-link btn-sm" onClick={() => { setVisit(null); setLines([emptyLine()]); setDispensing([]); }}>Change</button>
                        </div>
                    ) : (
                        <div className="mb-3">
                            <div className="input-icon input-icon-start position-relative mb-2"><span className="input-icon-addon"><i className="icon-search" /></span><input className="form-control" placeholder="Search patient name or visit number…" value={vq} onChange={(e) => setVq(e.target.value)} /></div>
                            <div className="border rounded" style={{ maxHeight: 190, overflowY: "auto" }}>
                                {(visits.data ?? []).map((v) => (
                                    <button key={v.id} type="button" className="d-flex w-100 justify-content-between align-items-center border-0 bg-transparent text-start px-3 py-2 pc-pick" onClick={() => pickVisit(v)}>
                                        <span><b className="text-dark">{v.patient.full_name}</b><span className="d-block fs-12 text-muted">{v.patient.patient_number} · {v.visit_number}</span></span>
                                        <span className="fs-12 text-muted">{formatDate(v.visit_at)}</span>
                                    </button>
                                ))}
                                {visits.data?.length === 0 && <p className="text-muted text-center py-3 mb-0 fs-13">No unbilled visits found.</p>}
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <>
                    <div className="pc-form-section">Patient (optional)</div>
                    <div className="mb-3"><PatientPicker value={patient} onChange={setPatient} /></div>
                </>
            )}

            <div className="pc-form-section">Items</div>
            <div className="border rounded mb-3" style={{ overflow: "visible" }}>
                <table className="table mb-0 align-middle">
                    <thead className="table-light"><tr><th style={{ width: 36 }}>#</th><th>Description</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 120 }}>Unit price</th><th className="text-end" style={{ width: 110 }}>Amount</th><th style={{ width: 40 }} /></tr></thead>
                    <tbody>
                        {lines.map((l, i) => (
                            <tr key={i}>
                                <td className="text-muted">{i + 1}</td>
                                <td><input className={`form-control form-control-sm${invalid(errors[`items.${i}.description`])}`} placeholder="e.g. Consultation, Dressing…" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /></td>
                                <td><input type="number" min={1} step="any" className="form-control form-control-sm text-end" placeholder="Qty" value={l.quantity} onKeyDown={blockSignKeys} onChange={(e) => setLine(i, { quantity: clampInput(e.target.value, 1) })} /></td>
                                <td><input type="number" min={0} step="0.01" className="form-control form-control-sm text-end" placeholder="0.00" value={l.unit_price} onKeyDown={blockSignKeys} onChange={(e) => setLine(i, { unit_price: clampInput(e.target.value) })} /></td>
                                <td className="text-end pc-nowrap">{formatMoney(Number(l.quantity || 0) * Number(l.unit_price || 0))}</td>
                                <td><button type="button" className="pc-act danger" aria-label="Remove row" title="Remove row" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}><i className="icon-trash-2" /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <button type="button" className="pc-add-row" onClick={() => setLines((ls) => [...ls, emptyLine()])}><i className="icon-circle-plus" />Add another item</button>
            </div>
            <div className="row">
                <Field label="Discount" className="col-md-4 mb-0"><input type="number" min={0} step="0.01" className="form-control" placeholder="0.00" value={discount} onKeyDown={blockSignKeys} onChange={(e) => setDiscount(clampInput(e.target.value))} /></Field>
                <Field label="Note" className="col-md-8 mb-0"><input className="form-control" placeholder="Optional note shown on the invoice" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
        </Modal>
    );
};

const InvoiceDetail = ({ id, onClose, onPay }: { id: number | null; onClose: () => void; onPay: (i: Invoice) => void }) => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const { organization } = useOrganization();
    const [voiding, setVoiding] = useState(false);
    const [err, setErr] = useState<string>();
    const { data: inv, isLoading, isError, error } = useQuery({ queryKey: ["invoices", "detail", id], queryFn: () => invoicesApi.get(id!), enabled: id !== null });

    const doVoid = useMutation({
        mutationFn: (reason: string) => invoicesApi.void(id!, reason),
        onSuccess: () => { toast.success("Invoice voided"); setVoiding(false); ["invoices", "finance"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); },
        onError: (e) => setErr(fieldErrors(e).reason ?? errorMessage(e)),
    });
    const clinic = organization?.name || undefined;

    return (
        <>
            <Modal
                open={id !== null && !voiding}
                title={inv ? `Invoice ${inv.invoice_number}` : "Invoice"}
                size="lg"
                onClose={onClose}
                footer={
                    <>
                        {inv && inv.status !== "void" && hasPermission("manage invoices") && Number(inv.paid_amount) === 0 && <button type="button" className="btn btn-outline-danger me-auto" onClick={() => { setErr(undefined); setVoiding(true); }}>Void invoice</button>}
                        {inv && <button type="button" className="btn btn-outline-primary" onClick={() => printInvoice(inv, clinic)}><i className="icon-printer me-1" />Print</button>}
                        {inv && inv.balance > 0 && inv.status !== "void" && hasPermission("record payments") && <button type="button" className="btn btn-primary" onClick={() => { onClose(); onPay(inv); }}><i className="icon-wallet me-1" />Record payment</button>}
                        <button type="button" className="btn btn-white" onClick={onClose}>Close</button>
                    </>
                }
            >
                {isLoading ? <PageLoader /> : isError || !inv ? <p className="text-danger mb-0">{errorMessage(error)}</p> : (
                    <>
                        <div className="row g-3 fs-14 mb-3">
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Patient</span>{inv.patient?.full_name ?? "Walk-in"}{inv.patient && <span className="d-block fs-12 text-muted">{inv.patient.patient_number}</span>}</div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Issued</span>{formatDateTime(inv.issued_at)}<span className="d-block fs-12 text-muted">{TYPE_LABEL[inv.invoice_type]}</span></div>
                            <div className="col-sm-4"><span className="d-block fs-12 text-muted">Status</span><InvoiceBadge status={inv.status} />{inv.void_reason && <span className="d-block fs-12 text-muted mt-1">{inv.void_reason}</span>}</div>
                        </div>
                        <div className="table-responsive border rounded">
                            <table className="table mb-0"><thead className="table-light"><tr><th>Description</th><th className="text-end">Qty</th><th className="text-end">Unit price</th><th className="text-end">Amount</th></tr></thead>
                                <tbody>{(inv.items ?? []).map((i) => <tr key={i.id}><td className="fw-medium text-dark">{i.description}</td><td className="text-end">{formatNumber(Number(i.quantity))}</td><td className="text-end">{formatMoney(Number(i.unit_price))}</td><td className="text-end">{formatMoney(Number(i.line_total))}</td></tr>)}</tbody></table>
                        </div>
                        <div className="d-flex justify-content-end mt-3">
                            <table className="fs-14" style={{ minWidth: 240 }}><tbody>
                                <tr><td className="text-muted pe-4">Subtotal</td><td className="text-end">{formatMoney(Number(inv.subtotal))}</td></tr>
                                {Number(inv.discount_amount) > 0 && <tr><td className="text-muted">Discount</td><td className="text-end">−{formatMoney(Number(inv.discount_amount))}</td></tr>}
                                <tr><td className="fw-bold pt-1">Total</td><td className="fw-bold text-end pt-1">{formatMoney(Number(inv.total_amount))}</td></tr>
                                <tr><td className="text-muted">Paid</td><td className="text-end text-success">{formatMoney(Number(inv.paid_amount))}</td></tr>
                                <tr><td className="fw-bold">Balance due</td><td className={`fw-bold text-end ${inv.balance > 0 ? "text-danger" : ""}`}>{formatMoney(inv.balance)}</td></tr>
                            </tbody></table>
                        </div>
                        {(inv.allocations ?? []).length > 0 && (
                            <>
                                <div className="pc-form-section mt-3">Payments</div>
                                <div className="table-responsive border rounded">
                                    <table className="table mb-0"><tbody>
                                        {(inv.allocations ?? []).map((a) => (
                                            <tr key={a.payment_id} className={a.payment.status === "reversed" ? "text-decoration-line-through text-muted" : ""}>
                                                <td className="fw-medium">{a.payment.receipt_number}</td><td>{formatDateTime(a.payment.payment_date)}</td><td>{METHOD_LABEL[a.payment.payment_method]}</td><td className="text-end">{formatMoney(Number(a.allocated_amount))}</td>
                                                <td className="text-end"><button type="button" className="btn btn-link btn-sm p-0" onClick={() => printPayment({ ...a.payment, allocations: [{ invoice: { id: inv.id, invoice_number: inv.invoice_number, patient: inv.patient } }] }, clinic)}>Receipt</button></td>
                                            </tr>
                                        ))}
                                    </tbody></table>
                                </div>
                            </>
                        )}
                        {inv.notes && <p className="fs-13 text-muted mt-3 mb-0">{inv.notes}</p>}
                    </>
                )}
            </Modal>
            <ReasonModal open={voiding} title="Void Invoice" description="The invoice is cancelled and its dispensed medicines can be billed again." confirmLabel="Void invoice" submitting={doVoid.isPending} error={err} onClose={() => setVoiding(false)} onConfirm={(r) => doVoid.mutate(r)} />
        </>
    );
};

export default Invoices;

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import PaymentModal from "../../components/finance/PaymentModal";
import ReasonModal from "../../components/reception/ReasonModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import DateRangePicker from "../../components/ui/DateRangePicker";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import StatCard from "../../components/ui/StatCard";
import { useOrganization } from "../../contexts/OrganizationContext";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { invoicesApi, paymentsApi } from "../../services/finance";
import { Invoice, METHOD_LABEL, Payment } from "../../types/finance";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatDateTime, formatMoney, localDate } from "../../utils/format";
import { printPayment } from "../../utils/receipt";
import SearchSelect from "../../components/ui/SearchSelect";

const Payments = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const { organization } = useOrganization();
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [method, setMethod] = useState("");
    const [status, setStatus] = useState("");
    const [from, setFrom] = useState(addDays(today, -30));
    const [to, setTo] = useState(today);
    const [picking, setPicking] = useState(false);
    const [paying, setPaying] = useState<Invoice | null>(null);
    const [reversing, setReversing] = useState<Payment | null>(null);
    const [err, setErr] = useState<string>();
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, method, status, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["payments", "list", params], queryFn: () => paymentsApi.list(params), placeholderData: keepPreviousData });
    const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

    const reverse = useMutation({
        mutationFn: (reason: string) => paymentsApi.reverse(reversing!.id, reason),
        onSuccess: () => { toast.success("Payment reversed"); setReversing(null); ["payments", "invoices", "finance", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); },
        onError: (e) => setErr(fieldErrors(e).reason ?? errorMessage(e)),
    });

    const columns: Column<Payment>[] = [
        { key: "no", header: "Receipt", className: "pc-nowrap", render: (p) => <span className="fw-medium text-primary">{p.receipt_number}</span> },
        { key: "date", header: "Date & Time", className: "pc-nowrap", render: (p) => formatDateTime(p.payment_date) },
        { key: "inv", header: "Invoice / Patient", render: (p) => { const i = p.allocations?.[0]?.invoice; return <div><span className="fw-medium text-dark">{i?.invoice_number ?? "—"}</span><span className="d-block fs-12 text-muted">{i?.patient?.full_name ?? "Walk-in"}</span></div>; } },
        { key: "method", header: "Method", render: (p) => <>{METHOD_LABEL[p.payment_method] ?? p.payment_method}{p.transaction_reference && <span className="d-block fs-12 text-muted">Ref {p.transaction_reference}</span>}</> },
        { key: "amt", header: "Amount", className: "text-end pc-nowrap", render: (p) => <span className={p.status === "reversed" ? "text-decoration-line-through text-muted" : "fw-medium"}>{formatMoney(Number(p.amount))}</span> },
        { key: "by", header: "Received by", render: (p) => p.receiver?.name },
        { key: "status", header: "Status", render: (p) => (p.status === "completed" ? <span className="badge badge-soft-success">Completed</span> : <span className="badge badge-soft-danger">Reversed</span>) },
        {
            key: "actions", header: "Actions", className: "text-end",
            render: (p) => (
                <RowActions actions={[
                    { label: "Print receipt", icon: "icon-printer", onClick: () => printPayment(p, organization?.name || undefined) },
                    { label: "Reverse payment", icon: "icon-undo-2", tone: "danger", hidden: p.status !== "completed" || !hasPermission("manage invoices"), onClick: () => { setErr(undefined); setReversing(p); } },
                ]} />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Payments"
                crumbs={["Finance", "Payments"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh"><i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} /></button>
                        {hasPermission("record payments") && <button type="button" className="btn btn-primary" onClick={() => setPicking(true)}><i className="icon-wallet me-1" />Record Payment</button>}
                    </>
                }
            />
            <div className="row">
                <div className="col-md-4 d-flex"><StatCard label="Collected" value={formatMoney(data?.total_collected ?? 0)} icon="icon-wallet" tone="success" hint="Completed payments in range" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Payments" value={data?.total ?? 0} icon="icon-receipt" tone="primary" hint="Matching your filters" /></div>
            </div>
            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6"><label className="form-label fs-13 mb-1">Search</label><div className="input-icon input-icon-start position-relative"><span className="input-icon-addon"><i className="icon-search" /></span><input type="search" className="form-control" placeholder="Receipt, invoice or reference" value={search} onChange={(e) => reset(setSearch)(e.target.value)} /></div></div>
                        <div className="col-xl-4 col-md-6"><label className="form-label fs-13 mb-1">Date range</label><DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} /></div>
                        <div className="col-xl-2 col-md-3"><label className="form-label fs-13 mb-1">Method</label><SearchSelect className="form-select" value={method} onChange={(e) => reset(setMethod)(e.target.value)}><option value="">All</option>{Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SearchSelect></div>
                        <div className="col-xl-2 col-md-3"><label className="form-label fs-13 mb-1">Status</label><SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}><option value="">All</option><option value="completed">Completed</option><option value="reversed">Reversed</option></SearchSelect></div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable columns={columns} rows={data?.data ?? []} rowKey={(p) => p.id} loading={isLoading} error={isError ? errorMessage(error) : null} emptyTitle="No payments yet" emptyMessage="Payments recorded against invoices appear here."
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />} />
                </div>
            </div>
            <InvoicePicker open={picking} onClose={() => setPicking(false)} onPick={(i) => { setPicking(false); setPaying(i); }} />
            <PaymentModal invoice={paying} onClose={() => setPaying(null)} onPaid={(p) => { if (window.confirm("Print the receipt?")) printPayment({ ...p, allocations: [{ invoice: { id: paying!.id, invoice_number: paying!.invoice_number, patient: paying!.patient } }], receiver: undefined }, organization?.name || undefined); }} />
            <ReasonModal open={!!reversing} title="Reverse Payment" description="The amount goes back onto the invoice as unpaid." confirmLabel="Reverse payment" submitting={reverse.isPending} error={err} onClose={() => setReversing(null)} onConfirm={(r) => reverse.mutate(r)} />
        </>
    );
};

const InvoicePicker = ({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (i: Invoice) => void }) => {
    const [term, setTerm] = useState("");
    const q = useDebounce(term.trim(), 300);
    const { data, isLoading } = useQuery({ queryKey: ["invoices", "outstanding", q], queryFn: () => invoicesApi.list({ outstanding: true, q, per_page: 20 }), enabled: open });
    return (
        <Modal open={open} title="Choose an unpaid invoice" onClose={onClose}>
            <div className="input-icon input-icon-start position-relative mb-3"><span className="input-icon-addon"><i className="icon-search" /></span><input className="form-control" placeholder="Invoice no. or patient name" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus /></div>
            <div className="border rounded" style={{ maxHeight: 340, overflowY: "auto" }}>
                {isLoading && <p className="text-muted text-center py-4 mb-0">Loading…</p>}
                {(data?.data ?? []).map((i) => (
                    <button key={i.id} type="button" className="d-flex w-100 justify-content-between align-items-center border-0 bg-transparent text-start px-3 py-2 pc-pick" onClick={() => onPick(i)}>
                        <span><b className="text-dark">{i.invoice_number}</b><span className="d-block fs-12 text-muted">{i.patient?.full_name ?? "Walk-in"} · {formatDateTime(i.issued_at)}</span></span>
                        <b className="text-danger">{formatMoney(i.balance)}</b>
                    </button>
                ))}
                {data && data.data.length === 0 && <p className="text-muted text-center py-4 mb-0">No unpaid invoices found.</p>}
            </div>
        </Modal>
    );
};

export default Payments;

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import BarList from "../../components/charts/BarList";
import ChartCard from "../../components/charts/ChartCard";
import ColumnChart, { ColumnDatum } from "../../components/charts/ColumnChart";
import DateRangePicker from "../../components/ui/DateRangePicker";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import StatCard from "../../components/ui/StatCard";
import { reportsApi } from "../../services/finance";
import { METHOD_LABEL, TYPE_LABEL } from "../../types/finance";
import { errorMessage } from "../../utils/apiError";
import { addDays, formatDate, formatMoney, localDate } from "../../utils/format";

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

const Reports = () => {
    const today = localDate();
    const [from, setFrom] = useState(addDays(today, -29));
    const [to, setTo] = useState(today);
    const { data, isLoading, isError, error } = useQuery({ queryKey: ["finance", "summary", from, to], queryFn: () => reportsApi.summary(from, to) });

    const cols = (key: "collected" | "expenses"): ColumnDatum[] =>
        (data?.daily ?? []).map((d, i, all) => {
            const step = Math.ceil(all.length / 10);
            const dt = new Date(`${d.date}T00:00:00`);
            return { key: d.date, label: all.length > 12 ? (i % step !== 0 && i !== all.length - 1 ? "" : String(dt.getDate())) : dt.toLocaleDateString(undefined, { day: "numeric", month: "short" }), fullLabel: dt.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), value: d[key] };
        });
    const peak = (c: ColumnDatum[]) => [c.reduce((a, b) => (b.value > a.value ? b : a), c[0])?.key].filter(Boolean) as string[];

    const exportCsv = () => {
        if (!data) return;
        const lines = [["Date", "Collected", "Expenses", "Net"], ...data.daily.map((d) => [d.date, d.collected, d.expenses, (d.collected - d.expenses).toFixed(2)]), [], ["Total", data.collected, data.expenses, data.net]];
        const blob = new Blob([lines.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `finance-${from}-to-${to}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const collected = cols("collected");
    const spent = cols("expenses");

    return (
        <>
            <PageHeader
                title="Financial Reports"
                crumbs={["Finance", "Reports"]}
                actions={
                    <>
                        <div style={{ minWidth: 290 }}><DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { setFrom(a); setTo(b); }} /></div>
                        <button type="button" className="btn btn-outline-primary" onClick={exportCsv} disabled={!data}><i className="icon-download me-1" />Export CSV</button>
                        <button type="button" className="btn btn-outline-light shadow" onClick={() => window.print()}><i className="icon-printer me-1" />Print</button>
                    </>
                }
            />
            {isLoading ? <PageLoader /> : isError || !data ? <p className="text-danger">{errorMessage(error)}</p> : (
                <>
                    <div className="row g-3 mb-3">
                        <div className="col-xl col-md-4 d-flex"><StatCard label="Invoiced" value={formatMoney(data.invoiced)} icon="icon-receipt" tone="primary" hint={`${data.invoice_count} invoices`} /></div>
                        <div className="col-xl col-md-4 d-flex"><StatCard label="Collected" value={formatMoney(data.collected)} icon="icon-wallet" tone="success" hint={`${data.payment_count} payments`} /></div>
                        <div className="col-xl col-md-4 d-flex"><StatCard label="Expenses" value={formatMoney(data.expenses)} icon="icon-hand-coins" tone="danger" hint="Posted expenses" /></div>
                        <div className="col-xl col-md-6 d-flex"><StatCard label="Net result" value={formatMoney(data.net)} icon="icon-chart-column" tone={data.net >= 0 ? "teal" : "orange"} hint="Collected − expenses" /></div>
                        <div className="col-xl col-md-6 d-flex"><StatCard label="Outstanding" value={formatMoney(data.outstanding)} icon="icon-clock" tone="warning" hint="All unpaid invoices today" /></div>
                    </div>
                    <div className="row g-3 mb-3">
                        <div className="col-xl-6 d-flex"><ChartCard title="Money collected" subtitle={`${formatDate(from)} – ${formatDate(to)}`} valueHeader="Collected" table={collected.map((c) => ({ label: c.fullLabel, value: formatMoney(c.value) }))}><ColumnChart data={collected} unit="USD" labelKeys={peak(collected)} emptyMessage="No payments in this range" /></ChartCard></div>
                        <div className="col-xl-6 d-flex"><ChartCard title="Money spent" subtitle={`${formatDate(from)} – ${formatDate(to)}`} valueHeader="Expenses" table={spent.map((c) => ({ label: c.fullLabel, value: formatMoney(c.value) }))}><ColumnChart data={spent} unit="USD" labelKeys={peak(spent)} emptyMessage="No expenses in this range" /></ChartCard></div>
                    </div>
                    <div className="row g-3 mb-3">
                        <div className="col-xl-4 d-flex"><ChartCard title="Collected by method" valueHeader="Amount" table={data.by_method.map((m) => ({ label: METHOD_LABEL[m.m] ?? m.m, value: formatMoney(Number(m.v)) }))}><BarList data={data.by_method.map((m) => ({ key: m.m, label: METHOD_LABEL[m.m] ?? m.m, value: Number(m.v) }))} unit="USD" /></ChartCard></div>
                        <div className="col-xl-4 d-flex"><ChartCard title="Invoiced by type" valueHeader="Amount" table={data.by_type.map((m) => ({ label: TYPE_LABEL[m.t] ?? m.t, value: formatMoney(Number(m.v)) }))}><BarList data={data.by_type.map((m) => ({ key: m.t, label: TYPE_LABEL[m.t] ?? m.t, value: Number(m.v) }))} unit="USD" /></ChartCard></div>
                        <div className="col-xl-4 d-flex"><ChartCard title="Expenses by category" valueHeader="Amount" table={data.by_category.map((m) => ({ label: m.n, value: formatMoney(Number(m.v)) }))}><BarList data={data.by_category.map((m) => ({ key: m.n, label: m.n, value: Number(m.v) }))} unit="USD" /></ChartCard></div>
                    </div>
                    <div className="card">
                        <div className="card-header"><h5 className="card-title mb-0">Oldest unpaid invoices</h5><span className="fs-12 text-muted">Collect these first.</span></div>
                        <div className="table-responsive">
                            <table className="table mb-0">
                                <thead className="table-light"><tr><th>Invoice</th><th>Patient</th><th>Issued</th><th className="text-end">Balance</th></tr></thead>
                                <tbody>
                                    {data.unpaid.length === 0 ? <tr><td colSpan={4} className="text-center text-muted py-4">Nothing outstanding 🎉</td></tr> : data.unpaid.map((u) => (
                                        <tr key={u.id}><td className="fw-medium text-primary">{u.invoice_number}</td><td>{u.patient}</td><td>{formatDate(u.issued_at)}</td><td className="text-end fw-medium text-danger">{formatMoney(u.balance)}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </>
    );
};

export default Reports;

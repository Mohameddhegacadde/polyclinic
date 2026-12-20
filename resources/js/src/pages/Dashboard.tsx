import { useQuery } from "@tanstack/react-query";
import { ReactNode } from "react";
import { useSelector } from "react-redux";
import DashboardCharts from "../components/charts/DashboardCharts";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import PageLoader from "../components/ui/PageLoader";
import StatCard from "../components/ui/StatCard";
import { dashboardService } from "../services/dashboard";
import { IRootState } from "../store";
import { formatMoney, formatNumber, timeAgo, titleCase } from "../utils/format";

const Section = ({ title, icon, children }: { title: string; icon: string; children: ReactNode }) => (
    <div className="mb-4">
        <h5 className="d-flex align-items-center gap-2 mb-3">
            <i className={`${icon} text-primary`} />
            {title}
        </h5>
        <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 g-3">{children}</div>
    </div>
);

const Col = ({ children }: { children: ReactNode }) => <div className="col d-flex">{children}</div>;

const Dashboard = () => {
    const user = useSelector((state: IRootState) => state.auth.user);
    const { data, isLoading, isError, error, refetch, isFetching, dataUpdatedAt } = useQuery({
        queryKey: ["dashboard"],
        queryFn: dashboardService.get,
        refetchInterval: 60_000, // queues change during the day
    });

    const role = user?.roles?.[0]?.name;
    const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

    const refreshButton = (
        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
        </button>
    );

    if (isLoading) return <PageLoader label="Loading dashboard..." />;

    if (isError) {
        return (
            <div className="card">
                <EmptyState
                    icon="icon-circle-alert"
                    title="Dashboard could not be loaded"
                    message={(error as any)?.message}
                    action={
                        <button type="button" className="btn btn-primary" onClick={() => refetch()}>
                            Try again
                        </button>
                    }
                />
            </div>
        );
    }

    const r = data?.reception;
    const d = data?.doctor;
    const p = data?.pharmacy;
    const f = data?.finance;
    const hasStats = !!(r || d || p || f);

    return (
        <>
            <PageHeader title="Dashboard" crumbs={[]} actions={refreshButton} />

            <div className="card bg-primary-gradient border-0 mb-4">
                <div className="card-body d-flex align-items-center justify-content-between flex-wrap gap-3">
                    <div>
                        <h3 className="text-white mb-1">Welcome, {user?.name}</h3>
                        <p className="text-white mb-0 opacity-75">
                            {role ? `${titleCase(role)} · ` : ""}
                            {today}
                        </p>
                    </div>
                    <span className="text-white fs-13 opacity-75">Updated {timeAgo(new Date(dataUpdatedAt).toISOString())}</span>
                </div>
            </div>

            {d && (
                <Section title="My Patients" icon="icon-stethoscope">
                    <Col><StatCard label="Assigned Today" value={formatNumber(d.assigned_today)} icon="icon-user-plus" /></Col>
                    <Col><StatCard label="Waiting for Me" value={formatNumber(d.waiting)} icon="icon-hourglass" tone="warning" /></Col>
                    <Col><StatCard label="In Consultation" value={formatNumber(d.in_consultation)} icon="icon-activity" tone="info" /></Col>
                    <Col><StatCard label="Completed Today" value={formatNumber(d.completed_today)} icon="icon-circle-check" tone="success" /></Col>
                    <Col><StatCard label="Prescriptions Pending" value={formatNumber(d.pending_prescriptions)} icon="icon-file-clock" tone="purple" hint="Not yet fully dispensed" /></Col>
                </Section>
            )}

            {r && (
                <Section title="Reception" icon="icon-concierge-bell">
                    <Col><StatCard label="Registered Patients" value={formatNumber(r.total_patients)} icon="icon-users" hint={`${formatNumber(r.patients_today)} new today`} /></Col>
                    <Col><StatCard label="Appointments Today" value={formatNumber(r.appointments_today)} icon="icon-calendar-days" tone="teal" hint={`${formatNumber(r.appointments_pending_today)} not arrived yet`} /></Col>
                    <Col><StatCard label="Visits Today" value={formatNumber(r.visits_today)} icon="icon-calendar-check" tone="info" /></Col>
                    <Col><StatCard label="Waiting" value={formatNumber(r.waiting)} icon="icon-hourglass" tone="warning" /></Col>
                    <Col><StatCard label="With a Doctor" value={formatNumber(r.with_doctor)} icon="icon-stethoscope" tone="purple" /></Col>
                    <Col><StatCard label="Completed Today" value={formatNumber(r.completed_today)} icon="icon-circle-check" tone="success" /></Col>
                </Section>
            )}

            {p && (
                <Section title="Pharmacy" icon="icon-pill">
                    <Col><StatCard label="Pending Prescriptions" value={formatNumber(p.pending_prescriptions)} icon="icon-file-clock" tone="warning" hint={`${formatNumber(p.prescriptions_today)} received today`} /></Col>
                    <Col><StatCard label="Dispensed Today" value={formatNumber(p.dispensed_today)} icon="icon-package-check" tone="success" /></Col>
                    <Col><StatCard label="Medicines" value={formatNumber(p.total_medicines)} icon="icon-pill-bottle" hint={`${formatNumber(p.in_stock)} in stock`} /></Col>
                    <Col><StatCard label="Low Stock" value={formatNumber(p.low_stock)} icon="icon-trending-down" tone="orange" /></Col>
                    <Col><StatCard label="Out of Stock" value={formatNumber(p.out_of_stock)} icon="icon-package-x" tone="danger" /></Col>
                    <Col><StatCard label="Expiring (90 days)" value={formatNumber(p.expiring_soon)} icon="icon-calendar-clock" tone="danger" hint="Batches with stock" /></Col>
                </Section>
            )}

            {(f || p) && (
                <Section title="Today's Revenue" icon="icon-wallet">
                    {f && <Col><StatCard label="Payments Received" value={formatMoney(f.payments_today)} icon="icon-banknote" tone="success" hint={`${formatNumber(f.payments_count_today)} payments`} /></Col>}
                    {p && <Col><StatCard label="Pharmacy Sales" value={formatMoney(p.sales_today)} icon="icon-shopping-bag" tone="info" /></Col>}
                </Section>
            )}

            {data?.charts && Object.keys(data.charts).length > 0 && <DashboardCharts charts={data.charts} />}

            {!hasStats && (
                <div className="card">
                    <EmptyState icon="icon-layout-dashboard" title="Nothing to show yet" message="Your role does not include any department statistics." />
                </div>
            )}

        </>
    );
};

export default Dashboard;

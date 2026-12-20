import { DashboardCharts as Charts } from "../../services/dashboard";
import { formatNumber } from "../../utils/format";
import BarList from "./BarList";
import ChartCard from "./ChartCard";
import ColumnChart, { ColumnDatum } from "./ColumnChart";

const TYPE_LABELS: Record<string, string> = { walk_in: "Walk-in", appointment: "Appointment", follow_up: "Follow-up", emergency: "Emergency" };

const toColumns = (rows: { date: string; total: number }[]): ColumnDatum[] =>
    rows.map((r) => {
        const d = new Date(`${r.date}T00:00:00`);
        return {
            key: r.date,
            label: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
            fullLabel: d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }),
            value: r.total,
        };
    });

const sum = (rows: { total: number }[]) => rows.reduce((s, r) => s + r.total, 0);

/** Trend charts; each card appears only when the API sent its series (permission-based). */
const DashboardCharts = ({ charts }: { charts: Charts }) => {
    const visits = charts.visits_by_day ? toColumns(charts.visits_by_day) : null;
    const appts = charts.appointments_next_7_days ? toColumns(charts.appointments_next_7_days) : null;
    const types = charts.visits_by_type?.map((t) => ({ key: t.type, label: TYPE_LABELS[t.type] ?? t.type, value: t.total }));

    // Label the latest day (today) and the busiest day only.
    const labelKeys = (cols: ColumnDatum[]) => {
        const busiest = cols.reduce((a, b) => (b.value > a.value ? b : a), cols[0]);
        return [cols[cols.length - 1]?.key, busiest?.key].filter(Boolean) as string[];
    };

    return (
        <div className="row g-3 mb-4">
            {visits && (
                <div className="col-xl-8 d-flex">
                    <ChartCard
                        title="Patient visits"
                        subtitle={`Last 14 days · ${formatNumber(sum(charts.visits_by_day!))} visits (cancelled excluded)`}
                        valueHeader="Visits"
                        table={visits.map((v) => ({ label: v.fullLabel, value: formatNumber(v.value) }))}
                    >
                        <ColumnChart data={visits} unit="visits" labelKeys={labelKeys(visits)} emptyMessage="No visits in the last 14 days" />
                    </ChartCard>
                </div>
            )}
            {types && (
                <div className="col-xl-4 d-flex">
                    <ChartCard title="Visit types" subtitle="Last 30 days" valueHeader="Visits" table={types.map((t) => ({ label: t.label, value: formatNumber(t.value) }))}>
                        <BarList data={types} unit="visits" />
                    </ChartCard>
                </div>
            )}
            {appts && (
                <div className="col-12 d-flex">
                    <ChartCard
                        title="Upcoming appointments"
                        subtitle={`Next 7 days · ${formatNumber(sum(charts.appointments_next_7_days!))} booked`}
                        valueHeader="Appointments"
                        table={appts.map((a) => ({ label: a.fullLabel, value: formatNumber(a.value) }))}
                    >
                        <ColumnChart data={appts} unit="appointments" labelKeys={labelKeys(appts)} emptyMessage="No appointments booked for the next 7 days" height={150} />
                    </ChartCard>
                </div>
            )}
        </div>
    );
};

export default DashboardCharts;

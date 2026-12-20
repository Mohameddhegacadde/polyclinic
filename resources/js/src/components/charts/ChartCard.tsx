import { ReactNode, useState } from "react";

export interface TableRow {
    label: string;
    value: string;
}

interface ChartCardProps {
    title: string;
    subtitle?: string;
    /** Same data as the chart, for the table view (accessibility / exact values). */
    table: TableRow[];
    valueHeader: string;
    children: ReactNode;
}

/** Card with a Chart / Table toggle so every value can be read without hovering. */
const ChartCard = ({ title, subtitle, table, valueHeader, children }: ChartCardProps) => {
    const [view, setView] = useState<"chart" | "table">("chart");

    return (
        <div className="card flex-fill mb-0">
            <div className="card-header d-flex align-items-start justify-content-between gap-2">
                <div>
                    <h5 className="card-title mb-0">{title}</h5>
                    {subtitle && <p className="fs-13 text-muted mb-0 mt-1">{subtitle}</p>}
                </div>
                <div className="btn-group btn-group-sm flex-shrink-0" role="group" aria-label={`${title} view`}>
                    {(["chart", "table"] as const).map((v) => (
                        <button key={v} type="button" className={`btn ${view === v ? "btn-primary" : "btn-white"}`} aria-pressed={view === v} onClick={() => setView(v)}>
                            {v === "chart" ? "Chart" : "Table"}
                        </button>
                    ))}
                </div>
            </div>
            <div className="card-body">
                {view === "chart" ? (
                    children
                ) : (
                    <div className="table-responsive pc-chart-table">
                        <table className="table table-sm mb-0">
                            <thead>
                                <tr>
                                    <th></th>
                                    <th className="text-end">{valueHeader}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {table.map((r) => (
                                    <tr key={r.label}>
                                        <td>{r.label}</td>
                                        <td className="text-end pc-tabular">{r.value}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChartCard;

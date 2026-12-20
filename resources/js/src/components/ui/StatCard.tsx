export type StatTone = "primary" | "success" | "warning" | "danger" | "info" | "purple" | "orange" | "teal";

interface StatCardProps {
    label: string;
    value: number | string;
    icon: string;
    tone?: StatTone;
    hint?: string;
}

/** Small KPI card built from the template's avatar + card classes. */
const StatCard = ({ label, value, icon, tone = "primary", hint }: StatCardProps) => (
    <div className="card pc-stat flex-fill mb-0">
        <div className="card-body d-flex align-items-center">
            <div className={`avatar avatar-lg me-3 bg-soft-${tone} text-${tone} rounded`}>
                <i className={`${icon} fs-20`} />
            </div>
            <div className="min-w-0">
                <p className="mb-1 fs-13 lh-sm">{label}</p>
                <div className="pc-stat-value">{value}</div>
                {hint && <p className="fs-12 mb-0 text-muted lh-sm">{hint}</p>}
            </div>
        </div>
    </div>
);

export default StatCard;

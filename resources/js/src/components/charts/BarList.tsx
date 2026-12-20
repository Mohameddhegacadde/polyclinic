import { useState } from "react";
import { formatNumber } from "../../utils/format";

export interface BarDatum {
    key: string;
    label: string;
    value: number;
}

interface BarListProps {
    data: BarDatum[];
    unit: string;
}

/** Horizontal single-series bars: row label, bar from a shared baseline, value at the tip. */
const BarList = ({ data, unit }: BarListProps) => {
    const [active, setActive] = useState<string | null>(null);
    const max = Math.max(1, ...data.map((d) => d.value));
    const total = data.reduce((s, d) => s + d.value, 0);

    return (
        <ul className="pc-barlist list-unstyled mb-0">
            {data.map((d) => (
                <li
                    key={d.key}
                    tabIndex={0}
                    aria-label={`${d.label}: ${formatNumber(d.value)} ${unit}`}
                    className={active === d.key ? "active" : ""}
                    onMouseEnter={() => setActive(d.key)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(d.key)}
                    onBlur={() => setActive(null)}
                >
                    <span className="pc-barlist-label">{d.label}</span>
                    <span className="pc-barlist-track">
                        <span className="pc-barlist-bar" style={{ width: `${(d.value / max) * 100}%` }} />
                        <span className="pc-barlist-value">{formatNumber(d.value)}</span>
                        {active === d.key && (
                            <span className="pc-chart-tip" role="tooltip">
                                {d.label}: {formatNumber(d.value)} {unit}
                                {total > 0 && ` · ${Math.round((d.value / total) * 100)}%`}
                            </span>
                        )}
                    </span>
                </li>
            ))}
        </ul>
    );
};

export default BarList;

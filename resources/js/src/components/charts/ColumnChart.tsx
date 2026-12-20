import { useState } from "react";
import { formatNumber } from "../../utils/format";
import { niceTicks } from "./scale";

export interface ColumnDatum {
    key: string;
    /** Short axis label (e.g. "Mon 14"). */
    label: string;
    /** Full label for the tooltip and screen readers. */
    fullLabel: string;
    value: number;
}

interface ColumnChartProps {
    data: ColumnDatum[];
    unit: string;
    /** Columns whose value is printed on the cap (keep it to one or two). */
    labelKeys?: string[];
    emptyMessage?: string;
    height?: number;
}

/**
 * Single-series column chart: one hue, columns capped at 24px with a 4px rounded
 * data end, hairline gridlines, a tooltip on hover/focus over the whole slot.
 */
const ColumnChart = ({ data, unit, labelKeys = [], emptyMessage, height = 180 }: ColumnChartProps) => {
    const [active, setActive] = useState<string | null>(null);
    const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)));
    const top = ticks[ticks.length - 1] || 1;
    const empty = data.every((d) => d.value === 0);

    return (
        <div className="pc-colchart">
            <div className="pc-colchart-plot" style={{ height }}>
                <div className="pc-colchart-grid" aria-hidden="true">
                    {ticks.map((t) => (
                        <div key={t} className="pc-colchart-gridline" style={{ bottom: `${(t / top) * 100}%` }}>
                            <span>{formatNumber(t)}</span>
                        </div>
                    ))}
                </div>
                <div className="pc-colchart-cols" role="list">
                    {data.map((d) => {
                        const pct = (d.value / top) * 100;
                        const isActive = active === d.key;
                        return (
                            <div
                                key={d.key}
                                role="listitem"
                                tabIndex={0}
                                aria-label={`${d.fullLabel}: ${formatNumber(d.value)} ${unit}`}
                                className={`pc-colchart-slot${isActive ? " active" : ""}`}
                                onMouseEnter={() => setActive(d.key)}
                                onMouseLeave={() => setActive(null)}
                                onFocus={() => setActive(d.key)}
                                onBlur={() => setActive(null)}
                            >
                                <div className="pc-colchart-bar" style={{ height: `${pct}%` }}>
                                    {labelKeys.includes(d.key) && d.value > 0 && !isActive && <span className="pc-colchart-cap">{formatNumber(d.value)}</span>}
                                    {isActive && (
                                        <div className="pc-chart-tip" role="tooltip">
                                            <span className="d-block fw-medium">{d.fullLabel}</span>
                                            {formatNumber(d.value)} {unit}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
                {empty && emptyMessage && <div className="pc-colchart-empty">{emptyMessage}</div>}
            </div>
            <div className="pc-colchart-labels" aria-hidden="true">
                {data.map((d) => (
                    <span key={d.key}>{d.label}</span>
                ))}
            </div>
        </div>
    );
};

export default ColumnChart;

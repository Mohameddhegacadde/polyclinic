import { useCallback, useEffect, useRef, useState } from "react";
import { Calendar, prettyDate, ymd } from "./DatePicker";
import Popover from "./Popover";

interface Props {
    from: string;
    to: string;
    onChange: (from: string, to: string) => void;
    max?: string;
    min?: string;
    className?: string;
}

const parse = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
};

const PRESETS: [string, () => [string, string]][] = [
    ["Today", () => [ymd(new Date()), ymd(new Date())]],
    ["Last 7 days", () => [ymd(new Date(Date.now() - 6 * 864e5)), ymd(new Date())]],
    ["Last 30 days", () => [ymd(new Date(Date.now() - 29 * 864e5)), ymd(new Date())]],
    ["This month", () => { const n = new Date(); return [ymd(new Date(n.getFullYear(), n.getMonth(), 1)), ymd(n)]; }],
];

/** From / To fields that open one two-month calendar with the range highlighted; Cancel / Apply. */
const DateRangePicker = ({ from, to, onChange, max, min, className = "" }: Props) => {
    const anchor = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [a, setA] = useState(from);
    const [b, setB] = useState(to);
    const [picking, setPicking] = useState<"from" | "to">("from");
    const [cursor, setCursor] = useState(() => (from ? parse(from) : new Date()));
    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (!open) return;
        setA(from);
        setB(to);
        setPicking("from");
        const c = from ? parse(from) : new Date();
        setCursor(new Date(c.getFullYear(), c.getMonth(), 1));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const pick = (d: string) => {
        if (picking === "from") {
            setA(d);
            if (b && d > b) setB("");
            setPicking("to");
        } else if (a && d < a) {
            setA(d);
            setB("");
        } else {
            setB(d);
            setPicking("from");
        }
    };

    const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const inRange = (d: string) => !!a && !!b && d > a && d < b;
    const isEdge = (d: string) => d === a || d === b;
    const apply = () => {
        if (a && b) {
            onChange(a, b);
            close();
        }
    };

    return (
        <div ref={anchor} className={className}>
            <button type="button" className={`form-control pc-picker${from ? "" : " empty"}`} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}>
                <i className="icon-calendar-range" />
                <span>{from && to ? `${prettyDate(from)}  →  ${prettyDate(to)}` : "Select date range"}</span>
            </button>
            <Popover anchor={anchor} open={open} onClose={close} className="pc-range" estimatedHeight={470}>
                <div className="pc-range-inputs">
                    <div>
                        <label>From</label>
                        <button type="button" className={`form-control pc-picker${picking === "from" ? " active" : ""}${a ? "" : " empty"}`} onClick={() => setPicking("from")}>
                            <span>{a ? prettyDate(a) : "Start date"}</span>
                        </button>
                    </div>
                    <div>
                        <label>To</label>
                        <button type="button" className={`form-control pc-picker${picking === "to" ? " active" : ""}${b ? "" : " empty"}`} onClick={() => setPicking("to")}>
                            <span>{b ? prettyDate(b) : "End date"}</span>
                        </button>
                    </div>
                </div>
                <div className="pc-range-presets">
                    {PRESETS.map(([label, fn]) => (
                        <button key={label} type="button" onClick={() => { const [x, y] = fn(); setA(x); setB(y); setPicking("from"); setCursor(new Date(parse(x).getFullYear(), parse(x).getMonth(), 1)); }}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="pc-range-months">
                    <Calendar cursor={cursor} onCursor={setCursor} hideNav="next" min={min} max={max} isSelected={isEdge} inRange={inRange} onPick={pick} />
                    <Calendar cursor={next} onCursor={(d) => setCursor(new Date(d.getFullYear(), d.getMonth() - 1, 1))} hideNav="prev" min={min} max={max} isSelected={isEdge} inRange={inRange} onPick={pick} />
                </div>
                <div className="pc-range-foot">
                    <button type="button" className="btn btn-white" onClick={close}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={!a || !b} onClick={apply}>Apply</button>
                </div>
            </Popover>
        </div>
    );
};

export default DateRangePicker;

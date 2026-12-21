import { useCallback, useEffect, useRef, useState } from "react";
import Popover from "./Popover";

/* ---------- date helpers (all values are local "YYYY-MM-DD" strings) ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s?: string | null) => {
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
    const [y, m, d] = s.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
export const prettyDate = (s?: string | null) => {
    const d = parse(s);
    return d ? `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}` : "";
};

/** 6 weeks starting Monday that contain the month. */
const gridFor = (year: number, month: number) => {
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
};

interface CalendarProps {
    /** Cursor month shown first. */
    cursor: Date;
    onCursor: (d: Date) => void;
    isSelected: (d: string) => boolean;
    inRange?: (d: string) => boolean;
    isEdge?: (d: string) => boolean;
    onPick: (d: string) => void;
    min?: string;
    max?: string;
    hideNav?: "prev" | "next";
    showTodayLink?: boolean;
}

/** One month grid with its header. Click the month/year title to jump to another month or year. */
export const Calendar = ({ cursor, onCursor, isSelected, inRange, isEdge, onPick, min, max, hideNav, showTodayLink }: CalendarProps) => {
    const [jump, setJump] = useState(false);
    const today = ymd(new Date());
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const shift = (n: number) => onCursor(new Date(y, m + n, 1));

    return (
        <div className="pc-cal">
            <div className="pc-cal-head">
                {showTodayLink ? (
                    <button type="button" className="pc-cal-today" onClick={() => onPick(today)} disabled={(!!min && today < min) || (!!max && today > max)}>
                        Today
                    </button>
                ) : (
                    <span />
                )}
                <button type="button" className="pc-cal-title" onClick={() => setJump((j) => !j)} aria-expanded={jump}>
                    {MONTHS[m]} {y}
                    <i className={`icon-chevron-${jump ? "up" : "down"}`} />
                </button>
                <span className="pc-cal-nav">
                    <button type="button" onClick={() => shift(-1)} aria-label="Previous month" style={{ visibility: hideNav === "prev" ? "hidden" : "visible" }}>
                        <i className="icon-chevron-left" />
                    </button>
                    <button type="button" onClick={() => shift(1)} aria-label="Next month" style={{ visibility: hideNav === "next" ? "hidden" : "visible" }}>
                        <i className="icon-chevron-right" />
                    </button>
                </span>
            </div>

            {jump ? (
                <div className="pc-cal-jump">
                    <div className="pc-cal-year">
                        <button type="button" onClick={() => onCursor(new Date(y - 1, m, 1))} aria-label="Previous year"><i className="icon-chevron-left" /></button>
                        <strong>{y}</strong>
                        <button type="button" onClick={() => onCursor(new Date(y + 1, m, 1))} aria-label="Next year"><i className="icon-chevron-right" /></button>
                    </div>
                    <div className="pc-cal-months">
                        {MONTHS.map((name, i) => (
                            <button key={name} type="button" className={i === m ? "on" : ""} onClick={() => { onCursor(new Date(y, i, 1)); setJump(false); }}>
                                {name.slice(0, 3)}
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <>
                    <div className="pc-cal-week">{WEEK.map((w) => <span key={w}>{w}</span>)}</div>
                    <div className="pc-cal-grid">
                        {gridFor(y, m).map((d) => {
                            const s = ymd(d);
                            const outside = d.getMonth() !== m;
                            const disabled = (!!min && s < min) || (!!max && s > max);
                            const sel = isSelected(s);
                            const cls = ["pc-cal-day", outside && "out", sel && "sel", s === today && "today", inRange?.(s) && "range", isEdge?.(s) && "edge"].filter(Boolean).join(" ");
                            return (
                                <button key={s} type="button" className={cls} disabled={disabled} onClick={() => onPick(s)} aria-label={prettyDate(s)} aria-pressed={sel}>
                                    {d.getDate()}
                                </button>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
};

interface DatePickerProps {
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    placeholder?: string;
    invalid?: boolean;
    id?: string;
    disabled?: boolean;
    /** Show a "Clear" button (for optional dates). */
    clearable?: boolean;
    className?: string;
    "aria-label"?: string;
}

/** Single date picker: a field that opens a calendar. Value is "YYYY-MM-DD". */
const DatePicker = ({ value, onChange, min, max, placeholder = "Select date", invalid, id, disabled, clearable, className = "", ...rest }: DatePickerProps) => {
    const anchor = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [cursor, setCursor] = useState(() => parse(value) ?? new Date());
    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (open) setCursor(parse(value) ?? new Date());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    return (
        <div ref={anchor} className={className}>
            <button
                id={id}
                type="button"
                disabled={disabled}
                className={`form-control pc-picker${invalid ? " is-invalid" : ""}${value ? "" : " empty"}`}
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={rest["aria-label"]}
            >
                <i className="icon-calendar-days" />
                <span>{value ? prettyDate(value) : placeholder}</span>
            </button>
            <Popover anchor={anchor} open={open} onClose={close} estimatedHeight={380}>
                <Calendar
                    cursor={cursor}
                    onCursor={setCursor}
                    showTodayLink
                    min={min}
                    max={max}
                    isSelected={(d) => d === value}
                    onPick={(d) => {
                        onChange(d);
                        close();
                    }}
                />
                {clearable && value && (
                    <div className="pc-cal-foot">
                        <button type="button" className="btn btn-white btn-sm w-100" onClick={() => { onChange(""); close(); }}>
                            Clear date
                        </button>
                    </div>
                )}
            </Popover>
        </div>
    );
};

export default DatePicker;

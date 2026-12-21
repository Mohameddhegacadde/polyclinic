import { useCallback, useEffect, useRef, useState } from "react";
import Popover from "./Popover";

interface Props {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    invalid?: boolean;
    id?: string;
    disabled?: boolean;
    /** Minute step in the list. */
    step?: number;
    className?: string;
    "aria-label"?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));

/** "HH:MM" picker: two scrollable columns (hours, minutes) in a popover. */
const TimePicker = ({ value, onChange, placeholder = "Select time", invalid, id, disabled, step = 5, className = "", ...rest }: Props) => {
    const anchor = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);
    const hRef = useRef<HTMLDivElement>(null);
    const mRef = useRef<HTMLDivElement>(null);

    const [h, m] = value ? value.split(":") : ["", ""];
    const minutes = Array.from({ length: Math.ceil(60 / step) }, (_, i) => pad(i * step));

    useEffect(() => {
        if (!open) return;
        // bring the chosen values into view
        requestAnimationFrame(() => {
            hRef.current?.querySelector(".on")?.scrollIntoView({ block: "center" });
            mRef.current?.querySelector(".on")?.scrollIntoView({ block: "center" });
        });
    }, [open]);

    const set = (hh: string, mm: string) => onChange(`${hh || "09"}:${mm || "00"}`);

    return (
        <div ref={anchor} className={className}>
            <button id={id} type="button" disabled={disabled} className={`form-control pc-picker${invalid ? " is-invalid" : ""}${value ? "" : " empty"}`} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label={rest["aria-label"]}>
                <i className="icon-clock" />
                <span>{value || placeholder}</span>
            </button>
            <Popover anchor={anchor} open={open} onClose={close} className="pc-time" estimatedHeight={300}>
                <div className="pc-time-cols">
                    <div>
                        <div className="pc-time-label">Hour</div>
                        <div className="pc-time-list" ref={hRef}>
                            {HOURS.map((x) => (
                                <button key={x} type="button" className={x === h ? "on" : ""} onClick={() => set(x, m)}>{x}</button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <div className="pc-time-label">Minute</div>
                        <div className="pc-time-list" ref={mRef}>
                            {minutes.map((x) => (
                                <button key={x} type="button" className={x === m ? "on" : ""} onClick={() => set(h, x)}>{x}</button>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="pc-cal-foot pc-time-foot">
                    <button type="button" className="btn btn-white btn-sm" onClick={() => { const n = new Date(); set(pad(n.getHours()), pad(Math.floor(n.getMinutes() / step) * step)); }}>Now</button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={close}>Done</button>
                </div>
            </Popover>
        </div>
    );
};

export default TimePicker;

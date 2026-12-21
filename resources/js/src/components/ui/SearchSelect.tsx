import { Children, CSSProperties, isValidElement, KeyboardEvent, ReactElement, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Popover from "./Popover";

interface Opt {
    value: string;
    label: string;
    disabled: boolean;
}

interface Props {
    /** Plain `<option>` elements, exactly as inside a native `<select>`. */
    children: ReactNode;
    value?: string | number | null;
    /** Receives `{ target: { value } }`, so `onChange={(e) => set(e.target.value)}` keeps working. */
    onChange?: (e: { target: { value: string } }) => void;
    className?: string;
    id?: string;
    disabled?: boolean;
    style?: CSSProperties;
    "aria-label"?: string;
    required?: boolean;
}

/** Text of an option's children: strings, numbers and nested elements, joined. */
const textOf = (node: ReactNode): string => {
    if (node === null || node === undefined || typeof node === "boolean") return "";
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(textOf).join("");
    if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
    return "";
};

const collect = (children: ReactNode, out: Opt[] = []): Opt[] => {
    Children.forEach(children, (child) => {
        if (!isValidElement(child)) return;
        const el = child as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
        if (el.type === "option") {
            const label = textOf(el.props.children).trim();
            out.push({ value: el.props.value !== undefined ? String(el.props.value) : label, label, disabled: !!el.props.disabled });
        } else {
            collect(el.props.children, out); // fragments / optgroups
        }
    });
    return out;
};

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Dropdown with a search box, used everywhere instead of a native <select>.
 * Same markup as a select for the caller: `<SearchSelect value onChange className="form-select"><option …/></SearchSelect>`.
 */
const SearchSelect = ({ children, value, onChange, className = "form-select", id, disabled, style, "aria-label": ariaLabel }: Props) => {
    const options = useMemo(() => collect(children), [children]);
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");
    const [active, setActive] = useState(0);
    const button = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const search = useRef<HTMLInputElement>(null);

    const current = String(value ?? "");
    const selected = options.find((o) => o.value === current);
    const placeholder = selected ? null : options.find((o) => o.value === "");
    const shown = useMemo(() => {
        const t = norm(q.trim());
        return t ? options.filter((o) => norm(o.label).includes(t)) : options;
    }, [options, q]);

    useEffect(() => {
        if (!open) return;
        setQ("");
        const i = options.findIndex((o) => o.value === current);
        setActive(i >= 0 ? i : 0);
        requestAnimationFrame(() => search.current?.focus());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }, [active, open]);

    const close = () => {
        setOpen(false);
        button.current?.focus();
    };
    const choose = (o: Opt) => {
        if (o.disabled) return;
        if (o.value !== current) onChange?.({ target: { value: o.value } });
        close();
    };
    const move = (dir: 1 | -1) => {
        if (!shown.length) return;
        let i = active;
        for (let n = 0; n < shown.length; n++) {
            i = (i + dir + shown.length) % shown.length;
            if (!shown[i].disabled) break;
        }
        setActive(i);
    };

    const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        else if (e.key === "Enter") { e.preventDefault(); if (shown[active]) choose(shown[active]); }
        else if (e.key === "Tab") setOpen(false);
    };
    const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            setOpen(true);
        }
    };

    const label = selected?.label ?? placeholder?.label ?? "";
    const isPlaceholder = !selected || selected.value === "";

    return (
        <>
            <button
                ref={button}
                id={id}
                type="button"
                className={`${className} pc-ss-toggle text-start`}
                style={style}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={onButtonKey}
            >
                <span className={isPlaceholder ? "pc-ss-placeholder" : ""}>{label || "\u00a0"}</span>
            </button>
            <Popover anchor={button} open={open} onClose={() => setOpen(false)} className="pc-ss-panel" estimatedHeight={320}>
                <div style={{ width: Math.max(button.current?.offsetWidth ?? 220, 220) }}>
                    <div className="pc-ss-search">
                        <i className="icon-search" />
                        <input
                            ref={search}
                            type="text"
                            placeholder="Search…"
                            aria-label="Search options"
                            value={q}
                            onChange={(e) => {
                                setQ(e.target.value);
                                setActive(0);
                            }}
                            onKeyDown={onSearchKey}
                        />
                    </div>
                    <div ref={list} className="pc-ss-list" role="listbox">
                        {shown.length === 0 ? (
                            <div className="pc-ss-empty">No match for “{q}”</div>
                        ) : (
                            shown.map((o, i) => (
                                <button
                                    key={`${o.value}-${i}`}
                                    type="button"
                                    role="option"
                                    data-i={i}
                                    aria-selected={o.value === current}
                                    disabled={o.disabled}
                                    className={`pc-ss-option${i === active ? " active" : ""}${o.value === current ? " selected" : ""}${o.value === "" ? " is-empty" : ""}`}
                                    onMouseEnter={() => setActive(i)}
                                    onClick={() => choose(o)}
                                >
                                    {o.label}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </Popover>
        </>
    );
};

export default SearchSelect;

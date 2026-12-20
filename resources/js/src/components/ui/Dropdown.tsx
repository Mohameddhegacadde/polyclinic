import { ReactNode, useEffect, useRef, useState } from "react";

interface DropdownProps {
    /** Renders the toggle; receives the open state. */
    toggle: (open: boolean) => ReactNode;
    children: ReactNode | ((close: () => void) => ReactNode);
    menuClassName?: string;
    className?: string;
}

/**
 * Bootstrap-styled dropdown driven by React state (Bootstrap's JS is not loaded).
 * Closes on outside click and on Escape.
 */
const Dropdown = ({ toggle, children, menuClassName = "", className = "" }: DropdownProps) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const close = () => setOpen(false);

    useEffect(() => {
        if (!open) return;
        const onClick = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) close();
        };
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        document.addEventListener("mousedown", onClick);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onClick);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div ref={ref} className={`pc-dropdown dropdown ${className}`}>
            <div onClick={() => setOpen((o) => !o)}>{toggle(open)}</div>
            <div className={`dropdown-menu ${menuClassName}${open ? " show" : ""}`}>
                {typeof children === "function" ? children(close) : children}
            </div>
        </div>
    );
};

export default Dropdown;

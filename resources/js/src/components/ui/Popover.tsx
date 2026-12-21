import { ReactNode, RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface PopoverProps {
    anchor: RefObject<HTMLElement>;
    open: boolean;
    onClose: () => void;
    children: ReactNode;
    className?: string;
    /** Rough height, used to decide whether to open above the field. */
    estimatedHeight?: number;
}

/** Floating panel placed under (or above) its anchor; rendered in <body> so modals never clip it. */
const Popover = ({ anchor, open, onClose, children, className = "", estimatedHeight = 360 }: PopoverProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

    const place = useCallback(() => {
        const a = anchor.current?.getBoundingClientRect();
        if (!a) return;
        const w = ref.current?.offsetWidth ?? 320;
        const h = ref.current?.offsetHeight ?? estimatedHeight;
        const below = window.innerHeight - a.bottom;
        const top = below < h + 12 && a.top > h + 12 ? a.top - h - 6 : a.bottom + 6;
        const left = Math.max(8, Math.min(a.left, window.innerWidth - w - 8));
        setPos({ top, left });
    }, [anchor, estimatedHeight]);

    useLayoutEffect(() => {
        if (open) place();
    }, [open, place, children]);

    useEffect(() => {
        if (!open) return;
        const down = (e: MouseEvent) => {
            const t = e.target as Node;
            if (!ref.current?.contains(t) && !anchor.current?.contains(t)) onClose();
        };
        const key = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener("resize", place);
        document.addEventListener("scroll", place, true);
        document.addEventListener("mousedown", down);
        document.addEventListener("keydown", key, true);
        return () => {
            window.removeEventListener("resize", place);
            document.removeEventListener("scroll", place, true);
            document.removeEventListener("mousedown", down);
            document.removeEventListener("keydown", key, true);
        };
    }, [open, onClose, place, anchor]);

    if (!open) return null;
    return createPortal(
        <div ref={ref} className={`pc-popover ${className}`} style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}>
            {children}
        </div>,
        document.body
    );
};

export default Popover;

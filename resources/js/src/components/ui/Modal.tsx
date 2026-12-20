import { ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";

interface ModalProps {
    open: boolean;
    title: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
    size?: "sm" | "lg" | "xl";
}

/** Bootstrap modal markup driven by React (no Bootstrap JS). */
const Modal = ({ open, title, onClose, children, footer, size }: ModalProps) => {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", onKey);
        document.body.classList.add("modal-open");
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.classList.remove("modal-open");
        };
    }, [open, onClose]);

    if (!open) return null;

    return createPortal(
        <>
            <div className="pc-modal-backdrop" onClick={onClose} />
            <div className="modal pc-modal" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
                <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable${size ? ` modal-${size}` : ""}`} onClick={(e) => e.stopPropagation()}>
                    <div className="modal-content">
                        <div className="modal-header">
                            <h5 className="modal-title">{title}</h5>
                            <button type="button" className="btn btn-icon btn-sm btn-white border-0" aria-label="Close" onClick={onClose}>
                                <i className="icon-x fs-18" />
                            </button>
                        </div>
                        <div className="modal-body">{children}</div>
                        {footer && <div className="modal-footer">{footer}</div>}
                    </div>
                </div>
            </div>
        </>,
        document.body
    );
};

export default Modal;

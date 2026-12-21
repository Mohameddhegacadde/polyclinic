import { ReactNode } from "react";
import Modal from "./Modal";

interface Props {
    open: boolean;
    title: string;
    message: ReactNode;
    confirmLabel?: string;
    tone?: "danger" | "primary";
    submitting?: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

/** "Are you sure?" dialog for deletes and other irreversible actions. */
const ConfirmModal = ({ open, title, message, confirmLabel = "Confirm", tone = "danger", submitting, onClose, onConfirm }: Props) => (
    <Modal
        open={open}
        title={title}
        size="sm"
        onClose={onClose}
        footer={
            <>
                <button type="button" className="btn btn-white" onClick={onClose} disabled={submitting}>
                    Cancel
                </button>
                <button type="button" className={`btn btn-${tone}`} onClick={onConfirm} disabled={submitting}>
                    {submitting && <span className="spinner-border spinner-border-sm me-2" />}
                    {confirmLabel}
                </button>
            </>
        }
    >
        <div className="d-flex gap-3">
            <span className={`avatar avatar-lg flex-shrink-0 rounded-circle bg-soft-${tone === "danger" ? "danger" : "primary"} text-${tone === "danger" ? "danger" : "primary"}`}>
                <i className={`${tone === "danger" ? "icon-trash-2" : "icon-info"} fs-20`} />
            </span>
            <div className="fs-14 align-self-center">{message}</div>
        </div>
    </Modal>
);

export default ConfirmModal;

import { FormEvent, useEffect, useState } from "react";
import Modal from "../ui/Modal";
import Field, { invalid } from "./Field";

interface ReasonModalProps {
    open: boolean;
    title: string;
    description?: string;
    confirmLabel: string;
    submitting: boolean;
    error?: string;
    onClose: () => void;
    onConfirm: (reason: string) => void;
}

/** Confirmation that requires a reason (cancel visit / cancel appointment). */
const ReasonModal = ({ open, title, description, confirmLabel, submitting, error, onClose, onConfirm }: ReasonModalProps) => {
    const [reason, setReason] = useState("");
    useEffect(() => {
        if (open) setReason("");
    }, [open]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (reason.trim()) onConfirm(reason.trim());
    };

    return (
        <Modal
            open={open}
            title={title}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={submitting}>
                        Keep it
                    </button>
                    <button type="submit" form="reason-form" className="btn btn-danger" disabled={submitting || !reason.trim()}>
                        {submitting && <span className="spinner-border spinner-border-sm me-2" />}
                        {confirmLabel}
                    </button>
                </>
            }
        >
            <form id="reason-form" onSubmit={submit}>
                {description && <p className="mb-3">{description}</p>}
                <Field label="Reason" required error={error} className="mb-0">
                    <input placeholder="Write the reason here" className={`form-control${invalid(error)}`} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
                </Field>
            </form>
        </Modal>
    );
};

export default ReasonModal;

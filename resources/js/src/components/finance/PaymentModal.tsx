import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../reception/Field";
import Modal from "../ui/Modal";
import { invoicesApi } from "../../services/finance";
import { Invoice, METHOD_LABEL, Payment } from "../../types/finance";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatMoney } from "../../utils/format";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import SearchSelect from "../ui/SearchSelect";

/** Record a payment against one invoice (defaults to the full balance). */
const PaymentModal = ({ invoice, onClose, onPaid }: { invoice: Invoice | null; onClose: () => void; onPaid?: (p: Payment) => void }) => {
    const qc = useQueryClient();
    const [amount, setAmount] = useState("");
    const [method, setMethod] = useState("cash");
    const [ref, setRef] = useState("");
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (invoice) {
            setAmount(String(invoice.balance));
            setMethod("cash");
            setRef("");
            setNotes("");
            setErrors({});
        }
    }, [invoice]);

    const save = useMutation({
        mutationFn: () => invoicesApi.pay(invoice!.id, { amount, payment_method: method, transaction_reference: ref || undefined, notes: notes || undefined }),
        onSuccess: (p) => {
            toast.success(`Payment ${p.receipt_number} recorded`);
            ["invoices", "payments", "dashboard", "finance"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
            onPaid?.(p);
            onClose();
        },
        onError: (e) => {
            const f = fieldErrors(e);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(e));
        },
    });
    const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); save.mutate(); };

    return (
        <Modal
            open={!!invoice}
            title="Record Payment"
            size="sm"
            onClose={onClose}
            footer={<><button type="button" className="btn btn-white" onClick={onClose}>Cancel</button><button type="submit" form="pay-form" className="btn btn-primary" disabled={save.isPending || !Number(amount)}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Record payment</button></>}
        >
            {invoice && (
                <form id="pay-form" onSubmit={submit} noValidate>
                    <div className="bg-light rounded p-3 mb-3 fs-14">
                        <div className="d-flex justify-content-between"><span className="text-muted">Invoice</span><b>{invoice.invoice_number}</b></div>
                        <div className="d-flex justify-content-between"><span className="text-muted">Patient</span><span>{invoice.patient?.full_name ?? "Walk-in"}</span></div>
                        <div className="d-flex justify-content-between"><span className="text-muted">Balance due</span><b className="text-danger">{formatMoney(invoice.balance)}</b></div>
                    </div>
                    <Field label="Amount" required error={errors.amount}>
                        <input type="number" min={0} step="0.01" className={`form-control${invalid(errors.amount)}`} placeholder="0.00" value={amount} onKeyDown={blockSignKeys} onChange={(e) => setAmount(clampInput(e.target.value))} autoFocus />
                    </Field>
                    <Field label="Payment method" required error={errors.payment_method}>
                        <SearchSelect className="form-select" value={method} onChange={(e) => setMethod(e.target.value)}>
                            {Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </SearchSelect>
                    </Field>
                    {method !== "cash" && (
                        <Field label="Reference" error={errors.transaction_reference} hint="Transaction or cheque number">
                            <input className="form-control" placeholder="e.g. TXN-88213" value={ref} onChange={(e) => setRef(e.target.value)} />
                        </Field>
                    )}
                    <Field label="Note" className="mb-0"><input className="form-control" placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
                </form>
            )}
        </Modal>
    );
};

export default PaymentModal;

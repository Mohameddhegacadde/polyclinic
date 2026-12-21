import { blockSignKeys, clampInput } from "../../utils/numeric";
import { useMutation } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { consultationsApi, ItemInput, medicinesApi } from "../../services/clinical";
import { ConsultationDetail, MedicineOption, PrescriptionItem } from "../../types/clinical";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatNumber } from "../../utils/format";
import Field, { invalid } from "../reception/Field";
import Modal from "../ui/Modal";
import { DURATIONS, FREQUENCIES, medicineLabel, ROUTES, stockOf } from "./labels";
import LookupInput from "./LookupInput";

interface Props {
    consultationId: number;
    open: boolean;
    /** Edit this line; omit to add a medicine. */
    item?: PrescriptionItem | null;
    onClose: () => void;
    onSaved: (c: ConsultationDetail) => void;
}

const EMPTY = { dose: "", route: "oral", frequency: "", duration: "", quantity_prescribed: "", instructions: "" };

const PrescriptionItemModal = ({ consultationId, open, item, onClose, onSaved }: Props) => {
    const editing = !!item;
    const [medicine, setMedicine] = useState<MedicineOption | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [allergyWarning, setAllergyWarning] = useState<string | null>(null);
    const [acknowledged, setAcknowledged] = useState(false);

    useEffect(() => {
        if (!open) return;
        setMedicine(item?.medicine ?? null);
        setForm(
            item
                ? {
                      dose: item.dose ?? "",
                      route: item.route ?? "oral",
                      frequency: item.frequency ?? "",
                      duration: item.duration ?? "",
                      quantity_prescribed: String(Number(item.quantity_prescribed)),
                      instructions: item.instructions ?? "",
                  }
                : EMPTY
        );
        setErrors({});
        setAllergyWarning(null);
        setAcknowledged(false);
    }, [open, item]);

    const mutation = useMutation({
        mutationFn: (input: ItemInput) => (editing ? consultationsApi.updateItem(consultationId, item!.id, input) : consultationsApi.addItem(consultationId, input)),
        onSuccess: (c) => {
            toast.success(editing ? "Prescription line updated" : `${medicine?.generic_name} added`);
            onSaved(c);
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            if (f.medicine_id?.startsWith("Allergy warning")) {
                setAllergyWarning(f.medicine_id);
                return;
            }
            setErrors(f);
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const set = (k: keyof typeof EMPTY, v: string) => {
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((e) => ({ ...e, [k]: "" }));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (!medicine) errs.medicine_id = "Choose a medicine.";
        if (!form.dose.trim()) errs.dose = "Required.";
        if (!form.frequency.trim()) errs.frequency = "Required.";
        if (!form.duration.trim()) errs.duration = "Required.";
        if (!(Number(form.quantity_prescribed) > 0)) errs.quantity_prescribed = "Enter a quantity above 0.";
        if (Object.keys(errs).length) return setErrors(errs);
        if (allergyWarning && !acknowledged) return;

        mutation.mutate({
            ...(!editing && { medicine_id: medicine!.id }),
            dose: form.dose.trim(),
            route: form.route,
            frequency: form.frequency.trim(),
            duration: form.duration.trim(),
            quantity_prescribed: Number(form.quantity_prescribed),
            instructions: form.instructions.trim() || undefined,
            ...(acknowledged && { acknowledge_allergy: true }),
        });
    };

    const unit = medicine?.unit?.abbreviation;
    const stock = medicine ? stockOf(medicine) : 0;

    return (
        <Modal
            open={open}
            title={editing ? "Edit Prescription Line" : "Add Medicine"}
            onClose={onClose}
            size="lg"
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="rx-item-form" className={`btn ${allergyWarning ? "btn-danger" : "btn-primary"}`} disabled={mutation.isPending || (!!allergyWarning && !acknowledged)}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        {allergyWarning ? "Prescribe Anyway" : editing ? "Save" : "Add to Prescription"}
                    </button>
                </>
            }
        >
            <form id="rx-item-form" onSubmit={submit} noValidate>
                <Field label="Medicine" required error={errors.medicine_id}>
                    {medicine ? (
                        <div className="d-flex align-items-center justify-content-between border rounded p-2">
                            <div className="min-w-0">
                                <span className="fw-medium text-dark">{medicineLabel(medicine)}</span>
                                <span className={`d-block fs-12 ${stock > 0 ? "text-success" : "text-danger"}`}>
                                    {stock > 0 ? `${formatNumber(stock)} ${unit ?? ""} in stock` : "Out of stock at the pharmacy"}
                                </span>
                            </div>
                            {!editing && (
                                <button
                                    type="button"
                                    className="btn btn-sm btn-white ms-2"
                                    onClick={() => {
                                        setMedicine(null);
                                        setAllergyWarning(null);
                                        setAcknowledged(false);
                                    }}
                                >
                                    Change
                                </button>
                            )}
                        </div>
                    ) : (
                        <LookupInput<MedicineOption>
                            queryKey="medicines"
                            fetcher={medicinesApi.lookup}
                            itemKey={(m) => m.id}
                            onPick={(m) => {
                                setMedicine(m);
                                setErrors((e) => ({ ...e, medicine_id: "" }));
                            }}
                            placeholder="Search by generic or brand name"
                            error={errors.medicine_id}
                            renderItem={(m) => (
                                <div className="d-flex justify-content-between gap-2">
                                    <span className="text-dark">{medicineLabel(m)}</span>
                                    <span className={`fs-12 flex-shrink-0 ${stockOf(m) > 0 ? "text-success" : "text-danger"}`}>{stockOf(m) > 0 ? `${formatNumber(stockOf(m))} in stock` : "Out of stock"}</span>
                                </div>
                            )}
                        />
                    )}
                </Field>

                {allergyWarning && (
                    <div className="alert alert-danger">
                        <p className="fw-medium mb-2">
                            <i className="icon-triangle-alert me-1" />
                            {allergyWarning}
                        </p>
                        <div className="form-check">
                            <input id="rx-ack" className="form-check-input" type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                            <label className="form-check-label" htmlFor="rx-ack">
                                I have reviewed the allergy and still want to prescribe this medicine. (This is recorded in the activity log.)
                            </label>
                        </div>
                    </div>
                )}

                <div className="row">
                    <div className="col-md-4">
                        <Field label="Dose" required error={errors.dose} htmlFor="rx-dose">
                            <input id="rx-dose" className={`form-control${invalid(errors.dose)}`} maxLength={100} value={form.dose} onChange={(e) => set("dose", e.target.value)} placeholder="e.g. 1 tablet, 500 mg" />
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Route" required error={errors.route} htmlFor="rx-route">
                            <select id="rx-route" className={`form-select${invalid(errors.route)}`} value={form.route} onChange={(e) => set("route", e.target.value)}>
                                {Object.entries(ROUTES).map(([v, l]) => (
                                    <option key={v} value={v}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Frequency" required error={errors.frequency} htmlFor="rx-freq">
                            <input id="rx-freq" placeholder="e.g. Twice daily" list="rx-freq-list" className={`form-control${invalid(errors.frequency)}`} maxLength={100} value={form.frequency} onChange={(e) => set("frequency", e.target.value)} />
                            <datalist id="rx-freq-list">
                                {FREQUENCIES.map((f) => (
                                    <option key={f} value={f} />
                                ))}
                            </datalist>
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Duration" required error={errors.duration} htmlFor="rx-dur">
                            <input id="rx-dur" placeholder="e.g. 5 days" list="rx-dur-list" className={`form-control${invalid(errors.duration)}`} maxLength={100} value={form.duration} onChange={(e) => set("duration", e.target.value)} />
                            <datalist id="rx-dur-list">
                                {DURATIONS.map((d) => (
                                    <option key={d} value={d} />
                                ))}
                            </datalist>
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Quantity to dispense" required error={errors.quantity_prescribed} htmlFor="rx-qty">
                            <div className="input-group">
                                <input id="rx-qty" placeholder="Total quantity to dispense" type="number" min="1" step="any" inputMode="decimal" className={`form-control${invalid(errors.quantity_prescribed)}`} value={form.quantity_prescribed} onKeyDown={blockSignKeys} onChange={(e) => set("quantity_prescribed", clampInput(e.target.value, 1))} />
                                {unit && <span className="input-group-text fs-12">{unit}</span>}
                            </div>
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Instructions" error={errors.instructions} htmlFor="rx-instr">
                            <input id="rx-instr" maxLength={255} className={`form-control${invalid(errors.instructions)}`} value={form.instructions} onChange={(e) => set("instructions", e.target.value)} placeholder="e.g. after meals" />
                        </Field>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default PrescriptionItemModal;

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { patientsApi } from "../../services/reception";
import { Patient, PatientInput, PatientSummary } from "../../types/reception";
import { ApiError, errorMessage, fieldErrors } from "../../utils/apiError";
import { formatDate, localDate } from "../../utils/format";
import Modal from "../ui/Modal";
import Field, { invalid } from "./Field";
import DatePicker from "../ui/DatePicker";
import SearchSelect from "../ui/SearchSelect";

interface PatientFormModalProps {
    open: boolean;
    /** Edit this patient; omit to register a new one. */
    patient?: Patient | null;
    onClose: () => void;
    onSaved?: (patient: Patient) => void;
}

const EMPTY: PatientInput = {
    full_name: "",
    sex: null,
    date_of_birth: "",
    phone: "",
    email: "",
    address: "",
    blood_group: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    notes: "",
};

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const toForm = (p: Patient): PatientInput => ({
    full_name: p.full_name,
    sex: p.sex,
    date_of_birth: p.date_of_birth ?? "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    address: p.address ?? "",
    blood_group: p.blood_group ?? "",
    emergency_contact_name: p.emergency_contact_name ?? "",
    emergency_contact_phone: p.emergency_contact_phone ?? "",
    notes: p.notes ?? "",
    is_active: p.is_active,
});

/** Empty strings are sent as null so optional columns stay NULL. */
const toPayload = (form: PatientInput): PatientInput =>
    Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim() : v])) as PatientInput;

const PatientFormModal = ({ open, patient, onClose, onSaved }: PatientFormModalProps) => {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<PatientInput>(EMPTY);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [duplicates, setDuplicates] = useState<PatientSummary[]>([]);
    const editing = !!patient;

    useEffect(() => {
        if (!open) return;
        setForm(patient ? toForm(patient) : EMPTY);
        setErrors({});
        setDuplicates([]);
    }, [open, patient]);

    const set = <K extends keyof PatientInput>(key: K, value: PatientInput[K]) => {
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((e) => ({ ...e, [key]: "" }));
        if (key === "phone" || key === "full_name" || key === "date_of_birth") setDuplicates([]);
    };

    const mutation = useMutation({
        mutationFn: (payload: PatientInput) => (editing ? patientsApi.update(patient!.id, payload) : patientsApi.create(payload)),
        onSuccess: (saved) => {
            toast.success(editing ? "Patient updated" : `Patient ${saved.patient_number} registered`);
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            onSaved?.(saved);
            onClose();
        },
        onError: (err: ApiError) => {
            if (Array.isArray(err?.duplicates)) {
                setDuplicates(err.duplicates as PatientSummary[]);
                return;
            }
            setErrors(fieldErrors(err));
            if (!err?.errors) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent, confirmDuplicate = false) => {
        e.preventDefault();
        if (!form.sex) {
            setErrors((er) => ({ ...er, sex: "Select the patient's gender." }));
            return;
        }
        mutation.mutate({ ...toPayload(form), ...(confirmDuplicate && { confirm_duplicate: true }) });
    };

    const text = (key: keyof PatientInput, label: string, opts: { required?: boolean; type?: string; col?: string; max?: number; placeholder?: string } = {}) => (
        <div className={opts.col ?? "col-md-4"}>
            <Field label={label} required={opts.required} error={errors[key]} htmlFor={`pf-${key}`}>
                <input
                    id={`pf-${key}`}
                    type={opts.type ?? "text"}
                    className={`form-control${invalid(errors[key])}`}
                    value={(form[key] as string) ?? ""}
                    maxLength={opts.max}
                    placeholder={opts.placeholder}
                    max={opts.type === "date" ? localDate() : undefined}
                    onChange={(e) => set(key, e.target.value as never)}
                />
            </Field>
        </div>
    );

    return (
        <Modal
            open={open}
            title={editing ? `Edit Patient · ${patient!.patient_number}` : "Register Patient"}
            onClose={onClose}
            size="lg"
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="patient-form" className="btn btn-primary" disabled={mutation.isPending || duplicates.length > 0}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        {editing ? "Save Changes" : "Register Patient"}
                    </button>
                </>
            }
        >
            <form id="patient-form" onSubmit={submit} noValidate>
                {duplicates.length > 0 && (
                    <div className="alert alert-warning">
                        <p className="fw-medium mb-2">
                            <i className="icon-circle-alert me-1" />
                            This patient may already be registered:
                        </p>
                        <ul className="mb-2 ps-3">
                            {duplicates.map((d) => (
                                <li key={d.id}>
                                    <a href={`/patients/${d.id}`} target="_blank" rel="noreferrer">
                                        {d.full_name}
                                    </a>{" "}
                                    · {d.patient_number}
                                    {d.phone ? ` · ${d.phone}` : ""}
                                    {d.date_of_birth ? ` · born ${formatDate(d.date_of_birth)}` : ""}
                                    {d.is_active === false ? " · inactive" : ""}
                                </li>
                            ))}
                        </ul>
                        <div className="d-flex gap-2">
                            <button type="button" className="btn btn-sm btn-white" onClick={() => setDuplicates([])}>
                                Review details
                            </button>
                            <button type="button" className="btn btn-sm btn-warning" disabled={mutation.isPending} onClick={(e) => submit(e as unknown as FormEvent, true)}>
                                It is a different person — register anyway
                            </button>
                        </div>
                    </div>
                )}

                <h6 className="mb-3">Personal details</h6>
                <div className="row">
                    {text("full_name", "Full Name", { required: true, col: "col-12", max: 200, placeholder: "e.g. Hodan Ali Warsame" })}
                    <div className="col-md-4">
                        <Field label="Gender" required error={errors.sex} htmlFor="pf-sex">
                            <SearchSelect id="pf-sex" className={`form-select${invalid(errors.sex)}`} value={form.sex ?? ""} onChange={(e) => set("sex", (e.target.value || null) as PatientInput["sex"])}>
                                <option value="">Select gender</option>
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                            </SearchSelect>
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Date of Birth" error={errors.date_of_birth} htmlFor="pf-date_of_birth">
                            <DatePicker id="pf-date_of_birth" max={localDate()} clearable placeholder="Select date of birth" invalid={!!errors.date_of_birth} value={form.date_of_birth ?? ""} onChange={(v) => set("date_of_birth", v as never)} />
                        </Field>
                    </div>
                    <div className="col-md-4">
                        <Field label="Blood Group" error={errors.blood_group} htmlFor="pf-blood">
                            <SearchSelect id="pf-blood" className={`form-select${invalid(errors.blood_group)}`} value={form.blood_group ?? ""} onChange={(e) => set("blood_group", e.target.value)}>
                                <option value="">Unknown</option>
                                {BLOOD_GROUPS.map((g) => (
                                    <option key={g}>{g}</option>
                                ))}
                            </SearchSelect>
                        </Field>
                    </div>
                </div>

                <h6 className="mb-3">Contact</h6>
                <div className="row">
                    {text("phone", "Phone", { type: "tel", max: 30, placeholder: "e.g. +252 61 000 0000" })}
                    {text("email", "Email", { type: "email", max: 150, placeholder: "name@example.com" })}
                    {text("address", "Address", { max: 255, placeholder: "District, street or landmark" })}
                    {text("emergency_contact_name", "Emergency Contact", { col: "col-md-6", max: 150, placeholder: "Full name of a relative or friend" })}
                    {text("emergency_contact_phone", "Emergency Contact Phone", { col: "col-md-6", type: "tel", max: 30, placeholder: "e.g. +252 61 000 0000" })}
                </div>

                <Field label="Notes" error={errors.notes} htmlFor="pf-notes">
                    <textarea id="pf-notes" placeholder="Other information about the patient (optional)" rows={2} className={`form-control${invalid(errors.notes)}`} maxLength={2000} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
                </Field>

                {editing && (
                    <div className="form-check form-switch">
                        <input id="pf-active" className="form-check-input" type="checkbox" checked={!!form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
                        <label className="form-check-label" htmlFor="pf-active">
                            Active record
                            <span className="d-block fs-12 text-muted">Inactive patients cannot be checked in or booked.</span>
                        </label>
                    </div>
                )}
            </form>
        </Modal>
    );
};

export default PatientFormModal;

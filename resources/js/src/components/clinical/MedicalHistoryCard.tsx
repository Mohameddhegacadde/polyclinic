import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { usePermission } from "../../hooks/usePermission";
import { AllergyInput, ConditionInput, historyApi } from "../../services/clinical";
import { Allergy, Condition } from "../../types/clinical";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatDate, localDate } from "../../utils/format";
import Field, { invalid } from "../reception/Field";
import Modal from "../ui/Modal";
import { ALLERGY_TYPES, CONDITION_TYPES, SEVERITY, SeverityBadge } from "./labels";
import DatePicker from "../ui/DatePicker";
import SearchSelect from "../ui/SearchSelect";

interface Props {
    patientId: number;
    /** Called after a change so a parent page (e.g. consultation) can refresh. */
    onChanged?: () => void;
}

const EMPTY_ALLERGY: AllergyInput = { allergy_type: "drug", allergen: "", severity: "moderate", reaction: "", noted_on: "" };
const EMPTY_CONDITION: ConditionInput = { condition_type: "chronic", condition_name: "", status: "active", onset_date: "", notes: "" };

const nullify = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === "" ? null : v])) as T;

/** Allergies and conditions for a patient, with add/edit for staff allowed to change them. */
const MedicalHistoryCard = ({ patientId, onChanged }: Props) => {
    const queryClient = useQueryClient();
    const { hasAnyPermission } = usePermission();
    const canEdit = hasAnyPermission(["edit patients", "manage consultations"]);

    const { data, isLoading } = useQuery({ queryKey: ["history", patientId], queryFn: () => historyApi.get(patientId) });

    const [allergy, setAllergy] = useState<{ open: boolean; editing: Allergy | null }>({ open: false, editing: null });
    const [condition, setCondition] = useState<{ open: boolean; editing: Condition | null }>({ open: false, editing: null });

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ["history", patientId] });
        onChanged?.();
    };

    const allergies = data?.allergies ?? [];
    const conditions = data?.conditions ?? [];

    return (
        <div className="card">
            <div className="card-header d-flex align-items-center justify-content-between">
                <h5 className="card-title mb-0">Medical History</h5>
            </div>
            <div className="card-body">
                {isLoading ? (
                    <p className="text-muted mb-0">Loading…</p>
                ) : (
                    <>
                        <div className="d-flex align-items-center justify-content-between mb-2">
                            <h6 className="mb-0">
                                <i className="icon-triangle-alert text-danger me-1" />
                                Allergies
                            </h6>
                            {canEdit && (
                                <button type="button" className="btn btn-sm btn-white" onClick={() => setAllergy({ open: true, editing: null })}>
                                    <i className="icon-plus me-1" />
                                    Add
                                </button>
                            )}
                        </div>
                        {allergies.length === 0 ? (
                            <p className="fs-13 text-muted">No known allergies.</p>
                        ) : (
                            <ul className="list-unstyled mb-3">
                                {allergies.map((a) => (
                                    <li key={a.id} className={`d-flex align-items-start justify-content-between gap-2 py-2 border-bottom${a.is_active ? "" : " opacity-50"}`}>
                                        <div className="min-w-0">
                                            <span className="fw-medium text-dark">{a.allergen}</span> <SeverityBadge severity={a.severity} />
                                            {!a.is_active && <span className="badge bg-light text-dark border ms-1">Inactive</span>}
                                            <span className="d-block fs-12 text-muted">
                                                {ALLERGY_TYPES[a.allergy_type]}
                                                {a.reaction ? ` · ${a.reaction}` : ""}
                                                {a.noted_on ? ` · since ${formatDate(a.noted_on)}` : ""}
                                            </span>
                                        </div>
                                        {canEdit && (
                                            <button type="button" className="btn btn-sm btn-white flex-shrink-0" onClick={() => setAllergy({ open: true, editing: a })} aria-label={`Edit allergy ${a.allergen}`}>
                                                <i className="icon-square-pen" />
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}

                        <div className="d-flex align-items-center justify-content-between mb-2">
                            <h6 className="mb-0">
                                <i className="icon-heart-pulse text-primary me-1" />
                                Conditions
                            </h6>
                            {canEdit && (
                                <button type="button" className="btn btn-sm btn-white" onClick={() => setCondition({ open: true, editing: null })}>
                                    <i className="icon-plus me-1" />
                                    Add
                                </button>
                            )}
                        </div>
                        {conditions.length === 0 ? (
                            <p className="fs-13 text-muted mb-0">No conditions recorded.</p>
                        ) : (
                            <ul className="list-unstyled mb-0">
                                {conditions.map((c) => (
                                    <li key={c.id} className={`d-flex align-items-start justify-content-between gap-2 py-2 border-bottom${c.status === "active" ? "" : " opacity-50"}`}>
                                        <div className="min-w-0">
                                            <span className="fw-medium text-dark">{c.condition_name}</span>
                                            {c.status === "resolved" && <span className="badge bg-light text-dark border ms-1">Resolved</span>}
                                            <span className="d-block fs-12 text-muted">
                                                {CONDITION_TYPES[c.condition_type]}
                                                {c.onset_date ? ` · since ${formatDate(c.onset_date)}` : ""}
                                                {c.notes ? ` · ${c.notes}` : ""}
                                            </span>
                                        </div>
                                        {canEdit && (
                                            <button type="button" className="btn btn-sm btn-white flex-shrink-0" onClick={() => setCondition({ open: true, editing: c })} aria-label={`Edit condition ${c.condition_name}`}>
                                                <i className="icon-square-pen" />
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </div>

            <AllergyModal patientId={patientId} state={allergy} onClose={() => setAllergy({ open: false, editing: null })} onSaved={refresh} />
            <ConditionModal patientId={patientId} state={condition} onClose={() => setCondition({ open: false, editing: null })} onSaved={refresh} />
        </div>
    );
};

const AllergyModal = ({ patientId, state, onClose, onSaved }: { patientId: number; state: { open: boolean; editing: Allergy | null }; onClose: () => void; onSaved: () => void }) => {
    const [form, setForm] = useState<AllergyInput>(EMPTY_ALLERGY);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const editing = state.editing;

    useEffect(() => {
        if (!state.open) return;
        setForm(editing ? { allergy_type: editing.allergy_type, allergen: editing.allergen, severity: editing.severity, reaction: editing.reaction ?? "", noted_on: editing.noted_on ?? "", is_active: editing.is_active } : EMPTY_ALLERGY);
        setErrors({});
    }, [state.open, editing]);

    const mutation = useMutation({
        mutationFn: (input: AllergyInput) => (editing ? historyApi.updateAllergy(patientId, editing.id, input) : historyApi.addAllergy(patientId, input)),
        onSuccess: () => {
            toast.success(editing ? "Allergy updated" : "Allergy recorded");
            onSaved();
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const set = (k: keyof AllergyInput, v: unknown) => {
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((e) => ({ ...e, [k]: "" }));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!form.allergen.trim()) return setErrors({ allergen: "Enter what the patient is allergic to." });
        mutation.mutate(nullify({ ...form, allergen: form.allergen.trim() }));
    };

    return (
        <Modal
            open={state.open}
            title={editing ? "Edit Allergy" : "Add Allergy"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="allergy-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="allergy-form" onSubmit={submit} noValidate>
                <div className="row">
                    <div className="col-sm-5">
                        <Field label="Type" required htmlFor="al-type">
                            <SearchSelect id="al-type" className="form-select" value={form.allergy_type} onChange={(e) => set("allergy_type", e.target.value)}>
                                {Object.entries(ALLERGY_TYPES).map(([v, l]) => (
                                    <option key={v} value={v}>
                                        {l}
                                    </option>
                                ))}
                            </SearchSelect>
                        </Field>
                    </div>
                    <div className="col-sm-7">
                        <Field label="Allergic to" required error={errors.allergen} htmlFor="al-allergen" hint={form.allergy_type === "drug" ? "Use the medicine's generic name (e.g. Amoxicillin) so prescribing can warn." : undefined}>
                            <input id="al-allergen" placeholder="e.g. Penicillin, peanuts, latex" className={`form-control${invalid(errors.allergen)}`} maxLength={150} value={form.allergen} onChange={(e) => set("allergen", e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-sm-5">
                        <Field label="Severity" required htmlFor="al-severity">
                            <SearchSelect id="al-severity" className="form-select" value={form.severity} onChange={(e) => set("severity", e.target.value)}>
                                {Object.entries(SEVERITY).map(([v, [l]]) => (
                                    <option key={v} value={v}>
                                        {l}
                                    </option>
                                ))}
                            </SearchSelect>
                        </Field>
                    </div>
                    <div className="col-sm-7">
                        <Field label="Noted on" error={errors.noted_on} htmlFor="al-noted">
                            <DatePicker id="al-noted" max={localDate()} placeholder="When was it noted?" clearable invalid={!!errors.noted_on} value={form.noted_on ?? ""} onChange={(v) => set("noted_on", v)} />
                        </Field>
                    </div>
                </div>
                <Field label="Reaction" error={errors.reaction} className={editing ? "mb-3" : "mb-0"} htmlFor="al-reaction">
                    <input id="al-reaction" className={`form-control${invalid(errors.reaction)}`} maxLength={255} value={form.reaction ?? ""} onChange={(e) => set("reaction", e.target.value)} placeholder="e.g. Rash, swelling, anaphylaxis" />
                </Field>
                {editing && (
                    <div className="form-check form-switch">
                        <input id="al-active" className="form-check-input" type="checkbox" checked={!!form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
                        <label className="form-check-label" htmlFor="al-active">
                            Active
                        </label>
                    </div>
                )}
            </form>
        </Modal>
    );
};

const ConditionModal = ({ patientId, state, onClose, onSaved }: { patientId: number; state: { open: boolean; editing: Condition | null }; onClose: () => void; onSaved: () => void }) => {
    const [form, setForm] = useState<ConditionInput>(EMPTY_CONDITION);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const editing = state.editing;

    useEffect(() => {
        if (!state.open) return;
        setForm(editing ? { condition_type: editing.condition_type, condition_name: editing.condition_name, status: editing.status, onset_date: editing.onset_date ?? "", notes: editing.notes ?? "" } : EMPTY_CONDITION);
        setErrors({});
    }, [state.open, editing]);

    const mutation = useMutation({
        mutationFn: (input: ConditionInput) => (editing ? historyApi.updateCondition(patientId, editing.id, input) : historyApi.addCondition(patientId, input)),
        onSuccess: () => {
            toast.success(editing ? "Condition updated" : "Condition recorded");
            onSaved();
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const set = (k: keyof ConditionInput, v: unknown) => {
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((e) => ({ ...e, [k]: "" }));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!form.condition_name.trim()) return setErrors({ condition_name: "Enter the condition." });
        mutation.mutate(nullify({ ...form, condition_name: form.condition_name.trim() }));
    };

    return (
        <Modal
            open={state.open}
            title={editing ? "Edit Condition" : "Add Condition"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="condition-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="condition-form" onSubmit={submit} noValidate>
                <Field label="Condition" required error={errors.condition_name} htmlFor="co-name">
                    <input id="co-name" className={`form-control${invalid(errors.condition_name)}`} maxLength={180} value={form.condition_name} onChange={(e) => set("condition_name", e.target.value)} placeholder="e.g. Hypertension, Appendectomy" />
                </Field>
                <div className="row">
                    <div className="col-sm-6">
                        <Field label="Type" required htmlFor="co-type">
                            <SearchSelect id="co-type" className="form-select" value={form.condition_type} onChange={(e) => set("condition_type", e.target.value)}>
                                {Object.entries(CONDITION_TYPES).map(([v, l]) => (
                                    <option key={v} value={v}>
                                        {l}
                                    </option>
                                ))}
                            </SearchSelect>
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label="Status" required htmlFor="co-status">
                            <SearchSelect id="co-status" className="form-select" value={form.status} onChange={(e) => set("status", e.target.value)}>
                                <option value="active">Active</option>
                                <option value="resolved">Resolved</option>
                            </SearchSelect>
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label="Since" error={errors.onset_date} htmlFor="co-onset">
                            <DatePicker id="co-onset" max={localDate()} placeholder="When did it start?" clearable invalid={!!errors.onset_date} value={form.onset_date ?? ""} onChange={(v) => set("onset_date", v)} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label="Notes" error={errors.notes} htmlFor="co-notes">
                            <input id="co-notes" placeholder="Extra details (optional)" maxLength={255} className={`form-control${invalid(errors.notes)}`} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
                        </Field>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default MedicalHistoryCard;

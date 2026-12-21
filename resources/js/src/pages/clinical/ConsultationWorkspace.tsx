import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import AllergyBanner from "../../components/clinical/AllergyBanner";
import { ConsultationStatusBadge, medicineLabel, PrescriptionStatusBadge, ROUTES, stockOf } from "../../components/clinical/labels";
import MedicalHistoryCard from "../../components/clinical/MedicalHistoryCard";
import PrescriptionItemModal from "../../components/clinical/PrescriptionItemModal";
import Field, { invalid } from "../../components/reception/Field";
import ReasonModal from "../../components/reception/ReasonModal";
import { VisitTypeBadge } from "../../components/reception/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import { consultationsApi, diagnosesApi, NotesInput, prescriptionsApi } from "../../services/clinical";
import { ConsultationDetail, Diagnosis, PrescriptionItem } from "../../types/clinical";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatDate, formatDateTime, formatNumber, localDate, sexLabel } from "../../utils/format";
import DatePicker from "../../components/ui/DatePicker";
import SearchSelect from "../../components/ui/SearchSelect";

const NOTE_FIELDS: { key: keyof NotesInput; label: string; placeholder: string }[] = [
    { key: "history_of_present_illness", label: "History of Present Illness", placeholder: "Onset, duration, symptoms, what has been tried…" },
    { key: "examination_notes", label: "Examination", placeholder: "General appearance, systems examined, findings…" },
    { key: "assessment", label: "Assessment", placeholder: "Clinical impression" },
    { key: "treatment_plan", label: "Plan", placeholder: "Treatment, advice, investigations, referral…" },
];

const notesOf = (c: ConsultationDetail): Record<string, string> => ({
    history_of_present_illness: c.history_of_present_illness ?? "",
    examination_notes: c.examination_notes ?? "",
    assessment: c.assessment ?? "",
    treatment_plan: c.treatment_plan ?? "",
    follow_up_date: c.follow_up_date ?? "",
});

const isPrimary = (d: Diagnosis) => d.pivot?.is_primary === true || d.pivot?.is_primary === 1;

const ConsultationWorkspace = () => {
    const { id } = useParams();
    const cid = Number(id);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const queryKey = ["consultations", "detail", cid];

    const { data: c, isLoading, isError, error, refetch } = useQuery({ queryKey, queryFn: () => consultationsApi.get(cid) });
    const diagnosisOptions = useQuery({ queryKey: ["diagnoses", "options"], queryFn: diagnosesApi.all, enabled: !!c?.can_edit, staleTime: 60_000 });

    const [notes, setNotes] = useState<Record<string, string>>({});
    const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
    const [itemModal, setItemModal] = useState<{ open: boolean; item: PrescriptionItem | null }>({ open: false, item: null });
    const [newDiagnosis, setNewDiagnosis] = useState<string | null>(null);
    const [confirmComplete, setConfirmComplete] = useState(false);
    const [cancelRx, setCancelRx] = useState<number | null>(null);
    const [cancelError, setCancelError] = useState<string>();

    useEffect(() => {
        if (c) setNotes(notesOf(c));
        // Only reset the form when another consultation loads, not on every refresh.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [c?.id]);

    const dirty = useMemo(() => !!c && Object.entries(notesOf(c)).some(([k, v]) => (notes[k] ?? "") !== v), [c, notes]);
    const update = (fresh: ConsultationDetail) => queryClient.setQueryData(queryKey, fresh);

    const saveNotes = useMutation({
        mutationFn: () =>
            consultationsApi.saveNotes(cid, Object.fromEntries(Object.entries(notes).map(([k, v]) => [k, v.trim() === "" ? null : v])) as NotesInput),
        onSuccess: (fresh) => {
            update(fresh);
            setNotes(notesOf(fresh));
            setNoteErrors({});
        },
        onError: (err) => {
            setNoteErrors(fieldErrors(err));
            toast.error(errorMessage(err));
        },
    });

    const diagnosis = useMutation({
        mutationFn: async (action: { type: "add" | "primary" | "remove"; id: number }) =>
            action.type === "add" ? consultationsApi.addDiagnosis(cid, action.id) : action.type === "primary" ? consultationsApi.setPrimary(cid, action.id) : consultationsApi.removeDiagnosis(cid, action.id),
        onSuccess: update,
        onError: (err) => toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err)),
    });

    const createDiagnosis = useMutation({
        mutationFn: (name: string) => diagnosesApi.create({ diagnosis_name: name }),
        onSuccess: (d) => {
            setNewDiagnosis(null);
            queryClient.invalidateQueries({ queryKey: ["diagnoses"] });
            diagnosis.mutate({ type: "add", id: d.id });
        },
        onError: (err) => toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err)),
    });

    const removeItem = useMutation({
        mutationFn: (itemId: number) => consultationsApi.removeItem(cid, itemId),
        onSuccess: (fresh) => {
            update(fresh);
            toast.success("Medicine removed");
        },
        onError: (err) => toast.error(errorMessage(err)),
    });

    const complete = useMutation({
        mutationFn: async () => {
            if (dirty) await saveNotes.mutateAsync();
            return consultationsApi.complete(cid);
        },
        onSuccess: ({ consultation, message }) => {
            update(consultation);
            setConfirmComplete(false);
            toast.success(message);
            queryClient.invalidateQueries({ queryKey: ["my-queue"] });
            queryClient.invalidateQueries({ queryKey: ["consultations"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            navigate("/my-queue");
        },
        onError: (err) => {
            setConfirmComplete(false);
            toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err));
        },
    });

    const cancelPrescription = useMutation({
        mutationFn: (reason: string) => prescriptionsApi.cancel(cancelRx!, reason),
        onSuccess: () => {
            toast.success("Prescription cancelled");
            setCancelRx(null);
            refetch();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setCancelError(f.reason);
            if (!f.reason) toast.error(errorMessage(err));
        },
    });

    if (isLoading) return <PageLoader />;
    if (isError || !c)
        return (
            <div className="card">
                <EmptyState icon="icon-circle-alert" title="Consultation not found" message={errorMessage(error)} action={<Link to="/consultations" className="btn btn-primary">Back</Link>} />
            </div>
        );

    const patient = c.visit.patient;
    const editable = c.can_edit;
    const rx = c.prescriptions.find((p) => p.status === "draft") ?? c.prescriptions[0];
    const items = rx?.items ?? [];
    const v = c.visit.latest_vitals;

    return (
        <>
            <PageHeader
                title={patient.full_name}
                crumbs={["Clinical", "Consultation", c.visit.visit_number]}
                actions={
                    <>
                        <Link to={editable ? "/my-queue" : "/consultations"} className="btn btn-white">
                            <i className="icon-arrow-left me-1" />
                            {editable ? "My Queue" : "Consultations"}
                        </Link>
                        {editable && (
                            <button type="button" className="btn btn-success" onClick={() => setConfirmComplete(true)}>
                                <i className="icon-circle-check me-1" />
                                Complete Consultation
                            </button>
                        )}
                    </>
                }
            />

            {/* Patient header */}
            <div className="card mb-3">
                <div className="card-body d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <div>
                        <h4 className="mb-1">
                            {patient.full_name} <ConsultationStatusBadge status={c.status} />
                        </h4>
                        <p className="mb-0 fs-13 text-muted">
                            {[patient.patient_number, sexLabel(patient.sex), patient.age != null ? `${patient.age} years` : null, patient.blood_group ? `Blood ${patient.blood_group}` : null].filter(Boolean).join(" · ")}
                        </p>
                    </div>
                    <div className="text-md-end fs-13">
                        <div>
                            {c.visit.visit_number} · <VisitTypeBadge type={c.visit.visit_type} />
                        </div>
                        <div className="text-muted">
                            {c.doctor.user.name} · started {formatDateTime(c.consultation_at)}
                            {c.signed_at && ` · completed ${formatDateTime(c.signed_at)}`}
                        </div>
                    </div>
                </div>
                <div className="card-footer bg-white">
                    <AllergyBanner allergies={patient.allergies} />
                    {c.visit.chief_complaint && (
                        <p className="mb-0 mt-2 fs-14">
                            <span className="text-muted">Complaint:</span> {c.visit.chief_complaint}
                        </p>
                    )}
                </div>
            </div>

            <div className="row">
                <div className="col-xl-8">
                    {/* Notes */}
                    <div className="card">
                        <div className="card-header d-flex align-items-center justify-content-between">
                            <h5 className="card-title mb-0">Clinical Notes</h5>
                            {editable && (
                                <span className="fs-12 text-muted">{saveNotes.isPending ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}</span>
                            )}
                        </div>
                        <div className="card-body">
                            {editable ? (
                                <form
                                    onSubmit={(e: FormEvent) => {
                                        e.preventDefault();
                                        saveNotes.mutate();
                                    }}
                                >
                                    {NOTE_FIELDS.map((f) => (
                                        <Field key={f.key} label={f.label} error={noteErrors[f.key]} htmlFor={`cn-${f.key}`}>
                                            <textarea
                                                id={`cn-${f.key}`}
                                                rows={f.key === "assessment" ? 2 : 3}
                                                maxLength={5000}
                                                className={`form-control${invalid(noteErrors[f.key])}`}
                                                placeholder={f.placeholder}
                                                value={notes[f.key] ?? ""}
                                                onChange={(e) => setNotes((n) => ({ ...n, [f.key]: e.target.value }))}
                                            />
                                        </Field>
                                    ))}
                                    <div className="d-flex align-items-end justify-content-between flex-wrap gap-2">
                                        <Field label="Follow-up date" error={noteErrors.follow_up_date} className="mb-0" htmlFor="cn-follow">
                                            <DatePicker id="cn-follow" min={addDays(localDate(), 1)} clearable placeholder="Choose follow-up date" invalid={!!noteErrors.follow_up_date} value={notes.follow_up_date ?? ""} onChange={(v) => setNotes((n) => ({ ...n, follow_up_date: v }))} />
                                        </Field>
                                        <button type="submit" className="btn btn-primary" disabled={!dirty || saveNotes.isPending}>
                                            {saveNotes.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                                            Save Notes
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <dl className="mb-0">
                                    {NOTE_FIELDS.map((f) => (
                                        <div key={f.key} className="mb-3">
                                            <dt className="fs-13 text-muted fw-normal">{f.label}</dt>
                                            <dd className="mb-0 pc-prewrap">{(c[f.key] as string) || "—"}</dd>
                                        </div>
                                    ))}
                                    <dt className="fs-13 text-muted fw-normal">Follow-up date</dt>
                                    <dd className="mb-0">{c.follow_up_date ? formatDate(c.follow_up_date) : "—"}</dd>
                                </dl>
                            )}
                        </div>
                    </div>

                    {/* Diagnoses */}
                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Diagnoses</h5>
                        </div>
                        <div className="card-body">
                            {editable && (
                                <div className="mb-3">
                                    <SearchSelect
                                        id="cw-diagnosis"
                                        className="form-select"
                                        value=""
                                        disabled={diagnosisOptions.isLoading || diagnosis.isPending}
                                        onChange={(e) => {
                                            if (e.target.value === "new") setNewDiagnosis("");
                                            else if (e.target.value) diagnosis.mutate({ type: "add", id: Number(e.target.value) });
                                        }}
                                    >
                                        <option value="">{diagnosisOptions.isLoading ? "Loading diagnoses…" : "Select a diagnosis to add…"}</option>
                                        {(diagnosisOptions.data ?? [])
                                            .filter((d) => !c.diagnoses.some((x) => x.id === d.id))
                                            .map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.diagnosis_code ? `${d.diagnosis_code} — ${d.diagnosis_name}` : d.diagnosis_name}
                                                </option>
                                            ))}
                                        <option value="new">+ Add a diagnosis that is not in the list…</option>
                                    </SearchSelect>
                                </div>
                            )}
                            {c.diagnoses.length === 0 ? (
                                <p className="text-muted mb-0">{editable ? "No diagnosis yet. At least one is needed to complete the consultation." : "No diagnosis recorded."}</p>
                            ) : (
                                <ul className="list-group">
                                    {c.diagnoses.map((d) => (
                                        <li key={d.id} className="list-group-item d-flex align-items-center justify-content-between gap-2">
                                            <div>
                                                {d.diagnosis_code && <span className="badge bg-light text-dark border me-2">{d.diagnosis_code}</span>}
                                                <span className="text-dark">{d.diagnosis_name}</span>
                                                {isPrimary(d) && <span className="badge badge-soft-primary ms-2">Primary</span>}
                                            </div>
                                            {editable && (
                                                <div className="d-flex gap-1 flex-shrink-0">
                                                    {!isPrimary(d) && (
                                                        <button type="button" className="btn btn-sm btn-white" disabled={diagnosis.isPending} onClick={() => diagnosis.mutate({ type: "primary", id: d.id })}>
                                                            Make primary
                                                        </button>
                                                    )}
                                                    <button type="button" className="btn btn-sm btn-white text-danger" disabled={diagnosis.isPending} onClick={() => diagnosis.mutate({ type: "remove", id: d.id })} aria-label={`Remove ${d.diagnosis_name}`}>
                                                        <i className="icon-x" />
                                                    </button>
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    {/* Prescription */}
                    <div className="card">
                        <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                            <div>
                                <h5 className="card-title mb-0">
                                    Prescription {rx && <span className="fs-13 text-muted fw-normal ms-1">{rx.prescription_number}</span>}
                                </h5>
                                {rx && rx.status !== "draft" && (
                                    <div className="mt-1">
                                        <PrescriptionStatusBadge status={rx.status} />
                                        {rx.cancel_reason && <span className="fs-12 text-muted ms-2">{rx.cancel_reason}</span>}
                                    </div>
                                )}
                            </div>
                            <div className="d-flex gap-2">
                                {editable && (
                                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setItemModal({ open: true, item: null })}>
                                        <i className="icon-plus me-1" />
                                        Add Medicine
                                    </button>
                                )}
                                {c.is_own && c.status === "signed" && rx?.status === "pending" && (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        onClick={() => {
                                            setCancelError(undefined);
                                            setCancelRx(rx.id);
                                        }}
                                    >
                                        Cancel Prescription
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="card-body p-0">
                            {items.length === 0 ? (
                                <p className="text-muted mb-0 p-3">{editable ? "No medicines yet. The prescription is sent to the pharmacy when you complete the consultation." : "No medicines prescribed."}</p>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table mb-0">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Medicine</th>
                                                <th>Dose</th>
                                                <th>Frequency</th>
                                                <th>Duration</th>
                                                <th className="text-end">Qty</th>
                                                {editable && <th />}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((it) => (
                                                <tr key={it.id}>
                                                    <td>
                                                        <span className="fw-medium text-dark">{medicineLabel(it.medicine)}</span>
                                                        <span className="d-block fs-12 text-muted">
                                                            {ROUTES[it.route ?? ""] ?? it.route}
                                                            {it.instructions ? ` · ${it.instructions}` : ""}
                                                            {editable && stockOf(it.medicine) <= 0 && <span className="text-danger"> · out of stock</span>}
                                                        </span>
                                                    </td>
                                                    <td>{it.dose}</td>
                                                    <td>{it.frequency}</td>
                                                    <td>{it.duration}</td>
                                                    <td className="text-end pc-nowrap">
                                                        {formatNumber(Number(it.quantity_prescribed))} {it.medicine.unit?.abbreviation}
                                                    </td>
                                                    {editable && (
                                                        <td className="text-end pc-nowrap">
                                                            <button type="button" className="btn btn-sm btn-white me-1" onClick={() => setItemModal({ open: true, item: it })} aria-label="Edit line">
                                                                <i className="icon-square-pen" />
                                                            </button>
                                                            <button type="button" className="btn btn-sm btn-white text-danger" disabled={removeItem.isPending} onClick={() => removeItem.mutate(it.id)} aria-label="Remove line">
                                                                <i className="icon-trash-2" />
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="col-xl-4">
                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Latest Vital Signs</h5>
                        </div>
                        <div className="card-body">
                            {!v ? (
                                <p className="text-muted mb-0">Not recorded for this visit.</p>
                            ) : (
                                <>
                                    <div className="row g-2 fs-14">
                                        {[
                                            ["Temp", v.temperature_c != null ? `${v.temperature_c} °C` : null],
                                            ["BP", v.systolic_bp && v.diastolic_bp ? `${v.systolic_bp}/${v.diastolic_bp}` : null],
                                            ["Pulse", v.pulse_bpm != null ? `${v.pulse_bpm} bpm` : null],
                                            ["Resp.", v.respiratory_rate != null ? `${v.respiratory_rate}/min` : null],
                                            ["SpO₂", v.oxygen_saturation != null ? `${v.oxygen_saturation}%` : null],
                                            ["Weight", v.weight_kg != null ? `${v.weight_kg} kg` : null],
                                        ].map(([label, value]) => (
                                            <div className="col-6" key={label as string}>
                                                <span className="d-block fs-12 text-muted">{label}</span>
                                                <span className="fw-medium text-dark">{value ?? "—"}</span>
                                            </div>
                                        ))}
                                    </div>
                                    <p className="fs-12 text-muted mb-0 mt-2">Measured {formatDateTime(v.measured_at)}</p>
                                </>
                            )}
                        </div>
                    </div>

                    <MedicalHistoryCard patientId={patient.id} onChanged={() => refetch()} />

                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Previous Consultations</h5>
                        </div>
                        <div className="card-body p-0">
                            {c.previous_consultations.length === 0 ? (
                                <p className="text-muted mb-0 p-3">First consultation for this patient.</p>
                            ) : (
                                <ul className="list-group list-group-flush">
                                    {c.previous_consultations.map((p) => (
                                        <li key={p.id} className="list-group-item">
                                            <Link to={`/consultations/${p.id}`} className="fw-medium">
                                                {formatDate(p.consultation_at)}
                                            </Link>
                                            <span className="fs-12 text-muted"> · {p.doctor.user.name}</span>
                                            <span className="d-block fs-13">{p.diagnoses.map((d) => d.diagnosis_name).join(", ") || p.assessment || "—"}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <PrescriptionItemModal consultationId={cid} open={itemModal.open} item={itemModal.item} onClose={() => setItemModal({ open: false, item: null })} onSaved={update} />

            <Modal
                open={newDiagnosis !== null}
                title="Add New Diagnosis"
                onClose={() => setNewDiagnosis(null)}
                size="sm"
                footer={
                    <>
                        <button type="button" className="btn btn-white" onClick={() => setNewDiagnosis(null)}>
                            Cancel
                        </button>
                        <button type="button" className="btn btn-primary" disabled={!newDiagnosis?.trim() || createDiagnosis.isPending} onClick={() => createDiagnosis.mutate(newDiagnosis!.trim())}>
                            Add
                        </button>
                    </>
                }
            >
                <Field label="Diagnosis name" required className="mb-0" hint="It is added to the shared list so other doctors can use it.">
                    <input placeholder="Diagnosis name" className="form-control" maxLength={180} value={newDiagnosis ?? ""} onChange={(e) => setNewDiagnosis(e.target.value)} autoFocus />
                </Field>
            </Modal>

            <Modal
                open={confirmComplete}
                title="Complete Consultation"
                onClose={() => setConfirmComplete(false)}
                footer={
                    <>
                        <button type="button" className="btn btn-white" onClick={() => setConfirmComplete(false)} disabled={complete.isPending}>
                            Keep Editing
                        </button>
                        <button type="button" className="btn btn-success" onClick={() => complete.mutate()} disabled={complete.isPending || c.diagnoses.length === 0}>
                            {complete.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                            Complete
                        </button>
                    </>
                }
            >
                <ul className="mb-3 ps-3">
                    <li>
                        {c.diagnoses.length} diagnosis{c.diagnoses.length === 1 ? "" : "es"}
                        {c.diagnoses.length === 0 && <span className="text-danger"> — add at least one first</span>}
                    </li>
                    <li>{items.length ? `${items.length} medicine${items.length === 1 ? "" : "s"} will be sent to the pharmacy` : "No medicines prescribed — the visit will be closed"}</li>
                    {dirty && <li>Your unsaved notes will be saved first</li>}
                </ul>
                <p className="mb-0 fs-13 text-muted">After completing, the notes, diagnoses and prescription can no longer be changed.</p>
            </Modal>

            <ReasonModal
                open={cancelRx !== null}
                title="Cancel Prescription"
                description="The pharmacy has not started this prescription. Cancelling withdraws it; the visit will be closed."
                confirmLabel="Cancel Prescription"
                submitting={cancelPrescription.isPending}
                error={cancelError}
                onClose={() => setCancelRx(null)}
                onConfirm={(reason) => cancelPrescription.mutate(reason)}
            />
        </>
    );
};


export default ConsultationWorkspace;

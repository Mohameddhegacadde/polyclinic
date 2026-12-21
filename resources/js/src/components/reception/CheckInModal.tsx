import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { usePermission } from "../../hooks/usePermission";
import { CheckInInput, visitsApi } from "../../services/reception";
import { PatientSummary, VisitDetail } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import Modal from "../ui/Modal";
import DoctorSelect from "./DoctorSelect";
import Field, { invalid } from "./Field";
import PatientPicker from "./PatientPicker";

interface CheckInModalProps {
    open: boolean;
    /** Pre-selected (and locked) patient, e.g. from the patient profile. */
    patient?: PatientSummary | null;
    onClose: () => void;
    onDone?: (visit: VisitDetail) => void;
}

/** Walk-in / follow-up / emergency check-in. Appointment check-in is done from the appointment. */
const CheckInModal = ({ open, patient, onClose, onDone }: CheckInModalProps) => {
    const queryClient = useQueryClient();
    const { hasPermission } = usePermission();
    const canAssign = hasPermission("assign doctors");

    const [selected, setSelected] = useState<PatientSummary | null>(null);
    const [visitType, setVisitType] = useState<CheckInInput["visit_type"]>("walk_in");
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [complaint, setComplaint] = useState("");
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!open) return;
        setSelected(patient ?? null);
        setVisitType("walk_in");
        setDoctorId("");
        setComplaint("");
        setNotes("");
        setErrors({});
    }, [open, patient]);

    const mutation = useMutation({
        mutationFn: visitsApi.checkIn,
        onSuccess: (visit) => {
            toast.success(`${visit.patient.full_name} checked in · ${visit.visit_number}`);
            queryClient.invalidateQueries({ queryKey: ["visits"] });
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            onDone?.(visit);
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!selected) {
            setErrors({ patient_id: "Select a patient." });
            return;
        }
        mutation.mutate({
            patient_id: selected.id,
            visit_type: visitType,
            chief_complaint: complaint.trim() || undefined,
            notes: notes.trim() || undefined,
            doctor_id: canAssign && doctorId ? doctorId : undefined,
        });
    };

    return (
        <Modal
            open={open}
            title="Check In Patient"
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="checkin-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Check In
                    </button>
                </>
            }
        >
            <form id="checkin-form" onSubmit={submit} noValidate>
                <Field label="Patient" required error={errors.patient_id}>
                    <PatientPicker value={selected} onChange={(p) => { setSelected(p); setErrors({}); }} locked={!!patient} error={errors.patient_id} />
                </Field>

                <Field label="Visit Type" required error={errors.visit_type}>
                    <div className="d-flex flex-wrap gap-2">
                        {(
                            [
                                ["walk_in", "Walk-in"],
                                ["follow_up", "Follow-up"],
                                ["emergency", "Emergency"],
                            ] as const
                        ).map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                className={`btn btn-sm ${visitType === value ? (value === "emergency" ? "btn-danger" : "btn-primary") : "btn-white"}`}
                                onClick={() => setVisitType(value)}
                                aria-pressed={visitType === value}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </Field>

                {canAssign && (
                    <Field label="Doctor" error={errors.doctor_id} hint="Optional — you can assign a doctor later from the queue." htmlFor="ci-doctor">
                        <DoctorSelect id="ci-doctor" value={doctorId} onChange={setDoctorId} error={errors.doctor_id} placeholder="Assign later" />
                    </Field>
                )}

                <Field label="Chief Complaint" error={errors.chief_complaint} htmlFor="ci-complaint">
                    <textarea id="ci-complaint" rows={2} maxLength={1000} className={`form-control${invalid(errors.chief_complaint)}`} value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder="Why is the patient here today?" />
                </Field>

                <Field label="Notes" error={errors.notes} className="mb-0" htmlFor="ci-notes">
                    <input id="ci-notes" placeholder="Reception notes (optional)" maxLength={1000} className={`form-control${invalid(errors.notes)}`} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
            </form>
        </Modal>
    );
};

export default CheckInModal;

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { visitsApi } from "../../services/reception";
import { Visit } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import Modal from "../ui/Modal";
import DoctorSelect from "./DoctorSelect";
import Field, { invalid } from "./Field";

interface AssignDoctorModalProps {
    visit: Visit | null;
    onClose: () => void;
}

const AssignDoctorModal = ({ visit, onClose }: AssignDoctorModalProps) => {
    const queryClient = useQueryClient();
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    const currentDoctor = visit?.current_assignment?.status === "assigned" ? visit.current_assignment : null;

    useEffect(() => {
        setDoctorId("");
        setNotes("");
        setErrors({});
    }, [visit]);

    const mutation = useMutation({
        mutationFn: () => visitsApi.assign(visit!.id, doctorId as number, notes.trim() || undefined),
        onSuccess: (v) => {
            toast.success(`${v.patient.full_name} assigned to ${v.current_assignment?.doctor.user.name}`);
            queryClient.invalidateQueries({ queryKey: ["visits"] });
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!doctorId) return setErrors({ doctor_id: "Select a doctor." });
        mutation.mutate();
    };

    return (
        <Modal
            open={!!visit}
            title={currentDoctor ? "Change Doctor" : "Assign Doctor"}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="assign-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        {currentDoctor ? "Change Doctor" : "Assign"}
                    </button>
                </>
            }
        >
            {visit && (
                <form id="assign-form" onSubmit={submit} noValidate>
                    <p className="mb-3">
                        <span className="fw-medium text-dark">{visit.patient?.full_name}</span> · {visit.visit_number}
                        {currentDoctor && (
                            <span className="d-block fs-13 text-muted">Currently with {currentDoctor.doctor.user.name}. The previous assignment is kept as history.</span>
                        )}
                    </p>
                    <Field label="Doctor" required error={errors.doctor_id} htmlFor="as-doctor">
                        <DoctorSelect id="as-doctor" value={doctorId} onChange={(id) => { setDoctorId(id); setErrors({}); }} error={errors.doctor_id} exclude={currentDoctor?.doctor_id} />
                    </Field>
                    <Field label="Note" error={errors.notes} className="mb-0" htmlFor="as-notes">
                        <input id="as-notes" maxLength={255} className={`form-control${invalid(errors.notes)}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={currentDoctor ? "Reason for the change" : "Optional"} />
                    </Field>
                </form>
            )}
        </Modal>
    );
};

export default AssignDoctorModal;

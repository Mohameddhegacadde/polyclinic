import { blockSignKeys, clampInput } from "../../utils/numeric";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { visitsApi, VitalsInput } from "../../services/reception";
import { Visit } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import Modal from "../ui/Modal";
import Field, { invalid } from "./Field";

interface VitalsModalProps {
    visit: Visit | null;
    onClose: () => void;
}

type Key = Exclude<keyof VitalsInput, "notes">;

const FIELDS: { key: Key; label: string; unit: string; step: string; min: number; max: number }[] = [
    { key: "temperature_c", label: "Temperature", unit: "°C", step: "0.1", min: 30, max: 45 },
    { key: "pulse_bpm", label: "Pulse", unit: "bpm", step: "1", min: 20, max: 250 },
    { key: "systolic_bp", label: "BP Systolic", unit: "mmHg", step: "1", min: 50, max: 300 },
    { key: "diastolic_bp", label: "BP Diastolic", unit: "mmHg", step: "1", min: 20, max: 200 },
    { key: "respiratory_rate", label: "Respiratory Rate", unit: "/min", step: "1", min: 4, max: 80 },
    { key: "oxygen_saturation", label: "SpO₂", unit: "%", step: "0.1", min: 50, max: 100 },
    { key: "weight_kg", label: "Weight", unit: "kg", step: "0.1", min: 0.3, max: 400 },
    { key: "height_cm", label: "Height", unit: "cm", step: "0.1", min: 20, max: 250 },
];

const VitalsModal = ({ visit, onClose }: VitalsModalProps) => {
    const queryClient = useQueryClient();
    const [values, setValues] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        setValues({});
        setErrors({});
    }, [visit]);

    const mutation = useMutation({
        mutationFn: (input: VitalsInput) => visitsApi.vitals(visit!.id, input),
        onSuccess: () => {
            toast.success("Vital signs recorded");
            queryClient.invalidateQueries({ queryKey: ["visits"] });
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const input = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== "")) as VitalsInput;
        if (Object.keys(input).filter((k) => k !== "notes").length === 0) {
            setErrors({ temperature_c: "Enter at least one measurement." });
            return;
        }
        mutation.mutate(input);
    };

    const set = (key: string, value: string) => {
        setValues((v) => ({ ...v, [key]: value }));
        setErrors((e) => ({ ...e, [key]: "" }));
    };

    return (
        <Modal
            open={!!visit}
            title="Record Vital Signs"
            onClose={onClose}
            size="lg"
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="vitals-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save Vitals
                    </button>
                </>
            }
        >
            {visit && (
                <form id="vitals-form" onSubmit={submit} noValidate>
                    <p className="mb-3">
                        <span className="fw-medium text-dark">{visit.patient?.full_name}</span> · {visit.visit_number}
                        <span className="d-block fs-13 text-muted">Fill in what was measured; empty fields are skipped.</span>
                    </p>
                    <div className="row">
                        {FIELDS.map((f) => (
                            <div className="col-md-3 col-6" key={f.key}>
                                <Field label={f.label} error={errors[f.key]} htmlFor={`vs-${f.key}`}>
                                    <div className="input-group">
                                        <input
                                            id={`vs-${f.key}`}
                                            type="number"
                                            inputMode="decimal"
                                            step={f.step}
                                            min={f.min}
                                            max={f.max}
                                            className={`form-control${invalid(errors[f.key])}`}
                                            placeholder={`Enter ${f.label.toLowerCase()}`}
                                            value={values[f.key] ?? ""}
                                            onKeyDown={blockSignKeys}
                                            onChange={(e) => set(f.key, clampInput(e.target.value, f.min ?? 0))}
                                        />
                                        <span className="input-group-text fs-12">{f.unit}</span>
                                    </div>
                                </Field>
                            </div>
                        ))}
                    </div>
                    <Field label="Notes" error={errors.notes} className="mb-0" htmlFor="vs-notes">
                        <input id="vs-notes" placeholder="Observations (optional)" maxLength={255} className={`form-control${invalid(errors.notes)}`} value={values.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
                    </Field>
                </form>
            )}
        </Modal>
    );
};

export default VitalsModal;

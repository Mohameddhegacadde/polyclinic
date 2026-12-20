import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDebounce } from "../../hooks/useDebounce";
import { patientsApi } from "../../services/reception";
import { PatientSummary } from "../../types/reception";
import { sexLabel } from "../../utils/format";
import { invalid } from "./Field";

interface PatientPickerProps {
    value: PatientSummary | null;
    onChange: (patient: PatientSummary | null) => void;
    error?: string;
    /** Hide the "change" link when the patient is fixed by the page. */
    locked?: boolean;
}

export const patientMeta = (p: PatientSummary) =>
    [p.patient_number, sexLabel(p.sex), p.age !== null && p.age !== undefined ? `${p.age} yrs` : null, p.phone].filter(Boolean).join(" · ");

/** Search-as-you-type patient selector (active patients only). */
const PatientPicker = ({ value, onChange, error, locked }: PatientPickerProps) => {
    const [term, setTerm] = useState("");
    const q = useDebounce(term.trim(), 300);

    const { data = [], isFetching } = useQuery({
        queryKey: ["patients", "lookup", q],
        queryFn: () => patientsApi.lookup(q),
        enabled: !value && q.length >= 2,
        staleTime: 30_000,
    });

    if (value) {
        return (
            <div className={`d-flex align-items-center justify-content-between border rounded p-2${error ? " border-danger" : ""}`}>
                <div className="d-flex align-items-center min-w-0">
                    <span className="avatar avatar-md bg-soft-primary text-primary rounded-circle me-2 flex-shrink-0">
                        <i className="icon-user-round" />
                    </span>
                    <div className="min-w-0">
                        <p className="mb-0 fw-medium text-dark text-truncate">{value.full_name}</p>
                        <p className="mb-0 fs-12 text-muted text-truncate">{patientMeta(value)}</p>
                    </div>
                </div>
                {!locked && (
                    <button type="button" className="btn btn-sm btn-white ms-2" onClick={() => onChange(null)}>
                        Change
                    </button>
                )}
            </div>
        );
    }

    const showResults = q.length >= 2;

    return (
        <div className="position-relative">
            <div className="input-icon input-icon-start position-relative">
                <span className="input-icon-addon">
                    <i className={isFetching ? "icon-loader spin" : "icon-search"} />
                </span>
                <input
                    type="search"
                    className={`form-control${invalid(error)}`}
                    placeholder="Search by name, phone or patient number"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    autoFocus
                />
            </div>
            {showResults && (
                <div className="list-group mt-1 shadow-sm pc-picker-results">
                    {data.length === 0 && !isFetching && <div className="list-group-item text-muted fs-13">No active patient matches “{q}”.</div>}
                    {data.map((p) => (
                        <button key={p.id} type="button" className="list-group-item list-group-item-action" onClick={() => onChange(p)}>
                            <span className="fw-medium text-dark">{p.full_name}</span>
                            <span className="d-block fs-12 text-muted">{patientMeta(p)}</span>
                        </button>
                    ))}
                </div>
            )}
            {!showResults && <div className="form-text">Type at least 2 characters.</div>}
        </div>
    );
};

export default PatientPicker;

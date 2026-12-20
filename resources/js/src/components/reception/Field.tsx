import { ReactNode } from "react";

interface FieldProps {
    label: string;
    error?: string;
    required?: boolean;
    hint?: string;
    className?: string;
    htmlFor?: string;
    children: ReactNode;
}

/** Label + control + validation message (Bootstrap markup). Give the control `is-invalid` via `invalid()`. */
const Field = ({ label, error, required, hint, className = "mb-3", htmlFor, children }: FieldProps) => (
    <div className={className}>
        <label className="form-label" htmlFor={htmlFor}>
            {label}
            {required && <span className="text-danger ms-1">*</span>}
        </label>
        {children}
        {error ? <div className="invalid-feedback d-block">{error}</div> : hint ? <div className="form-text">{hint}</div> : null}
    </div>
);

export const invalid = (error?: string) => (error ? " is-invalid" : "");

export default Field;

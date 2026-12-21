import { AllergySeverity, ConsultationStatus, PrescriptionStatus } from "../../types/clinical";

export const SEVERITY: Record<AllergySeverity, [string, string]> = {
    mild: ["Mild", "warning"],
    moderate: ["Moderate", "warning"],
    severe: ["Severe", "danger"],
    life_threatening: ["Life-threatening", "danger"],
};

export const ALLERGY_TYPES = { drug: "Drug", food: "Food", environmental: "Environmental", other: "Other" } as const;
export const CONDITION_TYPES = { chronic: "Chronic condition", past_illness: "Past illness", surgery: "Surgery", family_history: "Family history" } as const;

export const ROUTES: Record<string, string> = {
    oral: "Oral",
    iv: "Intravenous (IV)",
    im: "Intramuscular (IM)",
    sc: "Subcutaneous (SC)",
    topical: "Topical",
    inhaled: "Inhaled",
    rectal: "Rectal",
    sublingual: "Sublingual",
    ophthalmic: "Eye (ophthalmic)",
    otic: "Ear (otic)",
    nasal: "Nasal",
    other: "Other",
};

export const FREQUENCIES = ["Once daily", "Twice daily", "3 times daily", "4 times daily", "Every 4 hours", "Every 6 hours", "Every 8 hours", "Every 12 hours", "In the morning", "At night", "Before meals", "After meals", "Once a week", "When needed (PRN)", "Single dose", "Immediately (STAT)"];
export const DURATIONS = ["1 day", "2 days", "3 days", "5 days", "7 days", "10 days", "14 days", "21 days", "1 month", "2 months", "3 months", "6 months", "Ongoing"];

/** Preset list for a dropdown, keeping a saved value that is not a preset (older records). */
export const withCurrent = (presets: string[], current: string) => (current && !presets.includes(current) ? [current, ...presets] : presets);

const PRESCRIPTION: Record<PrescriptionStatus, [string, string]> = {
    draft: ["Draft", "secondary"],
    pending: ["At Pharmacy", "warning"],
    processing: ["Being Dispensed", "info"],
    partially_dispensed: ["Partly Dispensed", "purple"],
    dispensed: ["Dispensed", "success"],
    cancelled: ["Cancelled", "danger"],
};

export const PRESCRIPTION_STATUS_OPTIONS = Object.entries(PRESCRIPTION)
    .filter(([v]) => v !== "draft")
    .map(([value, [label]]) => ({ value, label }));

export const SeverityBadge = ({ severity }: { severity: AllergySeverity }) => {
    const [label, tone] = SEVERITY[severity] ?? [severity, "secondary"];
    return <span className={`badge badge-soft-${tone}`}>{label}</span>;
};

export const ConsultationStatusBadge = ({ status }: { status: ConsultationStatus }) =>
    status === "signed" ? <span className="badge badge-soft-success">Completed</span> : <span className="badge badge-soft-info">In Progress</span>;

export const PrescriptionStatusBadge = ({ status }: { status: PrescriptionStatus }) => {
    const [label, tone] = PRESCRIPTION[status] ?? [status, "secondary"];
    return <span className={`badge badge-soft-${tone}`}>{label}</span>;
};

export const medicineLabel = (m: { generic_name: string; brand_name?: string | null; strength?: string | null; dosage_form?: string | null }) =>
    [m.generic_name, m.strength, m.dosage_form].filter(Boolean).join(" ") + (m.brand_name ? ` (${m.brand_name})` : "");

export const stockOf = (m: { available_stock: string | number | null }) => Number(m.available_stock ?? 0);

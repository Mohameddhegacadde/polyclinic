import { Allergy } from "../../types/clinical";
import { SEVERITY } from "./labels";

/** Red banner listing active allergies; a quiet line when none are recorded. */
const AllergyBanner = ({ allergies, className = "" }: { allergies: Allergy[]; className?: string }) => {
    const active = allergies.filter((a) => a.is_active);
    if (active.length === 0) {
        return (
            <div className={`d-flex align-items-center gap-2 fs-13 text-muted ${className}`}>
                <i className="icon-shield-check text-success" />
                No known allergies recorded
            </div>
        );
    }

    return (
        <div className={`alert alert-danger d-flex align-items-start gap-2 mb-0 py-2 ${className}`} role="alert">
            <i className="icon-triangle-alert fs-18 mt-1" />
            <div>
                <strong>Allergies:</strong>{" "}
                {active.map((a, i) => (
                    <span key={a.id}>
                        {i > 0 && ", "}
                        <span className="fw-semibold">{a.allergen}</span>
                        <span className="fs-12"> ({SEVERITY[a.severity]?.[0] ?? a.severity}{a.reaction ? ` · ${a.reaction}` : ""})</span>
                    </span>
                ))}
            </div>
        </div>
    );
};

export default AllergyBanner;

import { AppointmentStatus, VisitStatus, VisitType } from "../../types/reception";

const VISIT: Record<VisitStatus, [string, string]> = {
    waiting: ["Waiting", "warning"],
    assigned: ["Assigned", "info"],
    in_consultation: ["In Consultation", "primary"],
    awaiting_pharmacy: ["Awaiting Pharmacy", "purple"],
    completed: ["Completed", "success"],
    cancelled: ["Cancelled", "danger"],
};

const APPOINTMENT: Record<AppointmentStatus, [string, string]> = {
    booked: ["Booked", "info"],
    confirmed: ["Confirmed", "primary"],
    arrived: ["Arrived", "success"],
    cancelled: ["Cancelled", "danger"],
    no_show: ["No-show", "secondary"],
};

const TYPE: Record<VisitType, string> = {
    walk_in: "Walk-in",
    appointment: "Appointment",
    follow_up: "Follow-up",
    emergency: "Emergency",
};

export const VisitStatusBadge = ({ status }: { status: VisitStatus }) => {
    const [label, tone] = VISIT[status] ?? [status, "secondary"];
    return <span className={`badge badge-soft-${tone}`}>{label}</span>;
};

export const AppointmentStatusBadge = ({ status }: { status: AppointmentStatus }) => {
    const [label, tone] = APPOINTMENT[status] ?? [status, "secondary"];
    return <span className={`badge badge-soft-${tone}`}>{label}</span>;
};

export const VisitTypeBadge = ({ type }: { type: VisitType }) =>
    type === "emergency" ? <span className="badge bg-danger">Emergency</span> : <span className="badge bg-light text-dark border">{TYPE[type] ?? type}</span>;

export const visitTypeLabel = (type: VisitType) => TYPE[type] ?? type;
export const VISIT_STATUS_OPTIONS = Object.entries(VISIT).map(([value, [label]]) => ({ value, label }));
export const APPOINTMENT_STATUS_OPTIONS = Object.entries(APPOINTMENT).map(([value, [label]]) => ({ value, label }));

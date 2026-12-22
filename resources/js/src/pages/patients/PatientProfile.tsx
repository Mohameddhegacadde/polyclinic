import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConsultationStatusBadge } from "../../components/clinical/labels";
import MedicalHistoryCard from "../../components/clinical/MedicalHistoryCard";
import AppointmentFormModal from "../../components/reception/AppointmentFormModal";
import CheckInModal from "../../components/reception/CheckInModal";
import PatientFormModal from "../../components/reception/PatientFormModal";
import { AppointmentStatusBadge, VisitStatusBadge, visitTypeLabel } from "../../components/reception/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import { usePermission } from "../../hooks/usePermission";
import { consultationsApi } from "../../services/clinical";
import { patientsApi } from "../../services/reception";
import { errorMessage } from "../../utils/apiError";
import { formatDate, formatDateTime, sexLabel } from "../../utils/format";

const Info = ({ icon, label, children }: { icon: string; label: string; children: ReactNode }) => (
    <div className="d-flex align-items-start mb-3">
        <span className="avatar avatar-sm bg-light text-dark rounded me-2 flex-shrink-0">
            <i className={icon} />
        </span>
        <div className="min-w-0">
            <p className="fs-12 text-muted mb-0">{label}</p>
            <p className="mb-0 text-dark text-break">{children || "—"}</p>
        </div>
    </div>
);

/** "Hodan Ali Warsame" -> "HW" (first and last word). */
const initials = (name: string) => {
    const words = name.trim().split(/\s+/);
    return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};

const PatientProfile = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { hasPermission } = usePermission();
    const [editing, setEditing] = useState(false);
    const [checkingIn, setCheckingIn] = useState(false);
    const [booking, setBooking] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const { data: p, isLoading, isError, error } = useQuery({
        queryKey: ["patients", "detail", Number(id)],
        queryFn: () => patientsApi.get(Number(id)),
    });

    const remove = useMutation({
        mutationFn: () => patientsApi.remove(p!.id),
        onSuccess: () => {
            toast.success("Patient deleted");
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            navigate("/patients");
        },
        onError: (err) => {
            toast.error(errorMessage(err));
            setDeleting(false);
        },
    });

    if (isLoading) return <PageLoader />;
    if (isError || !p)
        return (
            <div className="card">
                <EmptyState icon="icon-user-x" title="Patient not found" message={errorMessage(error, "This patient does not exist or was deleted.")} action={<Link to="/patients" className="btn btn-primary">Back to patients</Link>} />
            </div>
        );

    const canCheckIn = hasPermission("manage visits") && p.is_active && !p.open_visit;
    const canBook = hasPermission("manage appointments") && p.is_active;

    return (
        <>
            <PageHeader
                title={p.full_name}
                crumbs={["Reception", "Patients", p.patient_number]}
                actions={
                    <>
                        <Link to="/patients" className="btn btn-white">
                            <i className="icon-arrow-left me-1" />
                            Patients
                        </Link>
                        {canBook && (
                            <button type="button" className="btn btn-outline-primary" onClick={() => setBooking(true)}>
                                <i className="icon-calendar-plus me-1" />
                                Book Appointment
                            </button>
                        )}
                        {canCheckIn && (
                            <button type="button" className="btn btn-primary" onClick={() => setCheckingIn(true)}>
                                <i className="icon-log-in me-1" />
                                Check In
                            </button>
                        )}
                    </>
                }
            />

            {p.open_visit && (
                <div className="alert alert-info d-flex align-items-center justify-content-between flex-wrap gap-2">
                    <span>
                        <i className="icon-hourglass me-1" />
                        In the clinic now · visit <strong>{p.open_visit.visit_number}</strong>
                        {p.open_visit.current_assignment?.status === "assigned" && ` · with ${p.open_visit.current_assignment.doctor.user.name}`}
                    </span>
                    <Link to={`/visits/${p.open_visit.id}`} className="btn btn-sm btn-info">
                        Open visit
                    </Link>
                </div>
            )}
            {!p.is_active && <div className="alert alert-secondary">This patient record is inactive. Edit the patient to reactivate it.</div>}

            <div className="row">
                <div className="col-xl-4">
                    <div className="card">
                        <div className="card-body">
                            <div className="d-flex align-items-center mb-4">
                                <span className="avatar avatar-xl bg-soft-primary text-primary rounded-circle me-3 fs-20 fw-bold">
                                    {initials(p.full_name)}
                                </span>
                                <div className="min-w-0">
                                    <h5 className="mb-1 text-break">{p.full_name}</h5>
                                    <p className="mb-0 fs-13">
                                        <span className="text-primary fw-medium">{p.patient_number}</span>
                                        {p.is_active ? <span className="badge badge-soft-success ms-2">Active</span> : <span className="badge badge-soft-secondary ms-2">Inactive</span>}
                                    </p>
                                </div>
                            </div>
                            <Info icon="icon-user-round" label="Gender / Age">
                                {sexLabel(p.sex)}
                                {p.age !== null ? ` · ${p.age} years` : ""}
                            </Info>
                            <Info icon="icon-calendar-days" label="Date of Birth">{p.date_of_birth ? formatDate(p.date_of_birth) : null}</Info>
                            <Info icon="icon-droplet" label="Blood Group">{p.blood_group}</Info>
                            <Info icon="icon-phone" label="Phone">{p.phone}</Info>
                            <Info icon="icon-mail" label="Email">{p.email}</Info>
                            <Info icon="icon-map-pin" label="Address">{p.address}</Info>
                            <Info icon="icon-contact" label="Emergency Contact">
                                {[p.emergency_contact_name, p.emergency_contact_phone].filter(Boolean).join(" · ")}
                            </Info>
                            {p.notes && <Info icon="icon-notebook-pen" label="Notes">{p.notes}</Info>}
                            <p className="fs-12 text-muted mb-3">
                                Registered {formatDateTime(p.registered_at)}
                                {p.created_by ? ` by ${p.created_by.name}` : ""}
                            </p>
                            <div className="d-flex gap-2">
                                {hasPermission("edit patients") && (
                                    <button type="button" className="btn btn-white flex-fill" onClick={() => setEditing(true)}>
                                        <i className="icon-square-pen me-1" />
                                        Edit
                                    </button>
                                )}
                                {hasPermission("delete patients") && (
                                    <button type="button" className="btn btn-outline-danger" onClick={() => setDeleting(true)} title="Delete patient" aria-label="Delete patient">
                                        <i className="icon-trash-2" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                    <MedicalHistoryCard patientId={p.id} />
                </div>

                <div className="col-xl-8">
                    {hasPermission("view consultations") && <ConsultationHistory patientId={p.id} />}

                    <div className="card">
                        <div className="card-header d-flex align-items-center justify-content-between">
                            <h5 className="card-title mb-0">Upcoming Appointments</h5>
                            {hasPermission("view appointments") && (
                                <Link to="/appointments" className="fs-13">
                                    All appointments
                                </Link>
                            )}
                        </div>
                        <div className="card-body p-0">
                            {p.upcoming_appointments.length === 0 ? (
                                <p className="text-muted mb-0 p-3">No upcoming appointments.</p>
                            ) : (
                                <ul className="list-group list-group-flush">
                                    {p.upcoming_appointments.map((a) => (
                                        <li key={a.id} className="list-group-item d-flex align-items-center justify-content-between flex-wrap gap-2">
                                            <div>
                                                <span className="fw-medium text-dark">{formatDateTime(a.scheduled_at)}</span>
                                                <span className="fs-13 text-muted"> · {a.duration_minutes} min · {a.doctor?.user.name}</span>
                                                {a.reason && <span className="d-block fs-13">{a.reason}</span>}
                                            </div>
                                            <AppointmentStatusBadge status={a.status} />
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    <div className="card">
                        <div className="card-header d-flex align-items-center justify-content-between">
                            <h5 className="card-title mb-0">Visit History</h5>
                            <span className="badge bg-light text-dark border">{p.visits_count} total</span>
                        </div>
                        <div className="card-body p-0">
                            {p.recent_visits.length === 0 ? (
                                <p className="text-muted mb-0 p-3">No visits yet.</p>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table mb-0">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Visit</th>
                                                <th>Date</th>
                                                <th>Type</th>
                                                <th>Doctor</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {p.recent_visits.map((v) => (
                                                <tr key={v.id} onClick={() => navigate(`/visits/${v.id}`)} style={{ cursor: "pointer" }}>
                                                    <td className="pc-nowrap fw-medium text-primary">{v.visit_number}</td>
                                                    <td className="pc-nowrap">{formatDateTime(v.visit_at)}</td>
                                                    <td>{visitTypeLabel(v.visit_type)}</td>
                                                    <td>{v.current_assignment?.doctor.user.name ?? "—"}</td>
                                                    <td>
                                                        <VisitStatusBadge status={v.status} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <PatientFormModal open={editing} patient={p} onClose={() => setEditing(false)} />
            <CheckInModal open={checkingIn} patient={p} onClose={() => setCheckingIn(false)} onDone={(v) => navigate(`/visits/${v.id}`)} />
            <AppointmentFormModal open={booking} patient={p} onClose={() => setBooking(false)} />
            <Modal
                open={deleting}
                title="Delete Patient"
                onClose={() => setDeleting(false)}
                size="sm"
                footer={
                    <>
                        <button type="button" className="btn btn-white" onClick={() => setDeleting(false)} disabled={remove.isPending}>
                            Cancel
                        </button>
                        <button type="button" className="btn btn-danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
                            {remove.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                            Delete
                        </button>
                    </>
                }
            >
                <p className="mb-0">
                    Delete <strong>{p.full_name}</strong> ({p.patient_number})? The record moves to the trash and its history is kept.
                </p>
            </Modal>
        </>
    );
};

/** Latest consultations for the patient, newest first (doctors and admins). */
const ConsultationHistory = ({ patientId }: { patientId: number }) => {
    const navigate = useNavigate();
    const { data, isLoading } = useQuery({
        queryKey: ["consultations", "patient", patientId],
        queryFn: () => consultationsApi.list({ patient_id: patientId, per_page: 5 }),
    });
    const rows = data?.data ?? [];

    return (
        <div className="card">
            <div className="card-header d-flex align-items-center justify-content-between">
                <h5 className="card-title mb-0">Consultations</h5>
                {data && data.total > 0 && <span className="badge bg-light text-dark border">{data.total} total</span>}
            </div>
            <div className="card-body p-0">
                {isLoading ? (
                    <p className="text-muted mb-0 p-3">Loading…</p>
                ) : rows.length === 0 ? (
                    <p className="text-muted mb-0 p-3">No consultations yet.</p>
                ) : (
                    <div className="table-responsive">
                        <table className="table mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th>Date</th>
                                    <th>Doctor</th>
                                    <th>Diagnosis</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((c) => (
                                    <tr key={c.id} onClick={() => navigate(`/consultations/${c.id}`)} style={{ cursor: "pointer" }}>
                                        <td className="pc-nowrap">{formatDateTime(c.consultation_at)}</td>
                                        <td>{c.doctor.user.name}</td>
                                        <td>{c.diagnoses.map((d) => d.diagnosis_name).join(", ") || <span className="text-muted">—</span>}</td>
                                        <td>
                                            <ConsultationStatusBadge status={c.status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default PatientProfile;

import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import AllergyBanner from "../../components/clinical/AllergyBanner";
import { consultationsApi, historyApi } from "../../services/clinical";
import { AppointmentStatusBadge, VisitStatusBadge, VisitTypeBadge } from "../../components/reception/StatusBadge";
import { useVisitActions } from "../../components/reception/useVisitActions";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import { usePermission } from "../../hooks/usePermission";
import { visitsApi } from "../../services/reception";
import { VitalSigns } from "../../types/reception";
import { errorMessage } from "../../utils/apiError";
import { formatDateTime, sexLabel, titleCase } from "../../utils/format";

const bp = (v: VitalSigns) => (v.systolic_bp && v.diastolic_bp ? `${v.systolic_bp}/${v.diastolic_bp}` : "—");
const val = (n: number | null, unit = "") => (n === null || n === undefined ? "—" : `${n}${unit}`);

const VisitDetail = () => {
    const { id } = useParams();
    const { hasPermission } = usePermission();
    const actions = useVisitActions();
    const navigate = useNavigate();
    const isDoctor = hasPermission("manage consultations");

    // Doctors: offer Start/Continue only when this visit is in their own queue.
    const myQueue = useQuery({ queryKey: ["my-queue"], queryFn: consultationsApi.myQueue, enabled: isDoctor, retry: false });
    const startConsultation = useMutation({
        mutationFn: (visitId: number) => consultationsApi.start(visitId),
        onSuccess: (c) => navigate(`/consultations/${c.id}`),
        onError: (err) => toast.error(errorMessage(err)),
    });

    const { data: v, isLoading, isError, error } = useQuery({
        queryKey: ["visits", "detail", Number(id)],
        queryFn: () => visitsApi.get(Number(id)),
    });
    const history = useQuery({
        queryKey: ["history", v?.patient_id],
        queryFn: () => historyApi.get(v!.patient_id),
        enabled: !!v,
    });

    if (isLoading) return <PageLoader />;
    if (isError || !v)
        return (
            <div className="card">
                <EmptyState icon="icon-circle-alert" title="Visit not found" message={errorMessage(error, "This visit does not exist.")} action={<Link to="/visits" className="btn btn-primary">Back to visits</Link>} />
            </div>
        );

    const doctor = v.current_assignment && v.status !== "waiting" && v.status !== "cancelled" ? v.current_assignment.doctor.user.name : null;
    const mine = myQueue.data?.visits.find((q) => q.id === v.id);

    return (
        <>
            <PageHeader
                title={v.visit_number}
                crumbs={["Reception", "Patient Visits", v.visit_number]}
                actions={
                    <>
                        <Link to={isDoctor && !hasPermission("manage visits") ? "/my-queue" : "/queue"} className="btn btn-white">
                            <i className="icon-arrow-left me-1" />
                            {isDoctor && !hasPermission("manage visits") ? "My Queue" : "Queue"}
                        </Link>
                        {mine && (
                            <button type="button" className="btn btn-success" disabled={startConsultation.isPending} onClick={() => startConsultation.mutate(v.id)}>
                                <i className="icon-stethoscope me-1" />
                                {mine.consultation ? "Continue Consultation" : "Start Consultation"}
                            </button>
                        )}
                        {actions.can.cancel(v) && (
                            <button type="button" className="btn btn-outline-danger" onClick={() => actions.openCancel(v)}>
                                <i className="icon-circle-x me-1" />
                                Cancel Visit
                            </button>
                        )}
                        {actions.can.vitals(v) && (
                            <button type="button" className="btn btn-white" onClick={() => actions.openVitals(v)}>
                                <i className="icon-heart-pulse me-1" />
                                Record Vitals
                            </button>
                        )}
                        {actions.can.assign(v) && (
                            <button type="button" className="btn btn-primary" onClick={() => actions.openAssign(v)}>
                                <i className="icon-stethoscope me-1" />
                                {doctor ? "Change Doctor" : "Assign Doctor"}
                            </button>
                        )}
                    </>
                }
            />

            {history.data && <AllergyBanner allergies={history.data.allergies} className="mb-3" />}

            {v.status === "cancelled" && (
                <div className="alert alert-danger">
                    Cancelled {formatDateTime(v.cancelled_at)}
                    {v.cancelled_by ? ` by ${v.cancelled_by.name}` : ""} — {v.cancellation_reason}
                </div>
            )}

            <div className="row">
                <div className="col-xl-4">
                    <div className="card">
                        <div className="card-body">
                            <div className="d-flex align-items-center justify-content-between mb-3">
                                <h5 className="mb-0">Visit</h5>
                                <VisitStatusBadge status={v.status} />
                            </div>
                            <dl className="row mb-0 fs-14">
                                <dt className="col-5 fw-normal text-muted">Visit No.</dt>
                                <dd className="col-7 fw-medium text-dark">{v.visit_number}</dd>
                                <dt className="col-5 fw-normal text-muted">Checked in</dt>
                                <dd className="col-7">{formatDateTime(v.visit_at)}</dd>
                                <dt className="col-5 fw-normal text-muted">Type</dt>
                                <dd className="col-7">
                                    <VisitTypeBadge type={v.visit_type} />
                                </dd>
                                <dt className="col-5 fw-normal text-muted">Doctor</dt>
                                <dd className="col-7">{doctor ?? <span className="text-warning fw-medium">Not assigned</span>}</dd>
                                {v.appointment && (
                                    <>
                                        <dt className="col-5 fw-normal text-muted">Appointment</dt>
                                        <dd className="col-7">
                                            {v.appointment.appointment_number} <AppointmentStatusBadge status={v.appointment.status} />
                                            <span className="d-block fs-12 text-muted">{formatDateTime(v.appointment.scheduled_at)}</span>
                                        </dd>
                                    </>
                                )}
                                <dt className="col-5 fw-normal text-muted">Complaint</dt>
                                <dd className="col-7 text-break">{v.chief_complaint || "—"}</dd>
                                {v.notes && (
                                    <>
                                        <dt className="col-5 fw-normal text-muted">Notes</dt>
                                        <dd className="col-7 text-break">{v.notes}</dd>
                                    </>
                                )}
                                <dt className="col-5 fw-normal text-muted">Checked in by</dt>
                                <dd className="col-7 mb-0">{v.created_by?.name ?? "—"}</dd>
                            </dl>
                        </div>
                    </div>

                    <div className="card">
                        <div className="card-body">
                            <h5 className="mb-3">Patient</h5>
                            <p className="mb-1">
                                {hasPermission("view patients") ? (
                                    <Link to={`/patients/${v.patient.id}`} className="fw-medium">
                                        {v.patient.full_name}
                                    </Link>
                                ) : (
                                    <span className="fw-medium text-dark">{v.patient.full_name}</span>
                                )}
                            </p>
                            <p className="fs-13 text-muted mb-1">
                                {[v.patient.patient_number, sexLabel(v.patient.sex), v.patient.age != null ? `${v.patient.age} years` : null].filter(Boolean).join(" · ")}
                            </p>
                            <p className="fs-13 mb-0">
                                {v.patient.phone && (
                                    <>
                                        <i className="icon-phone me-1" />
                                        {v.patient.phone}
                                    </>
                                )}
                                {v.patient.blood_group && <span className="badge badge-soft-danger ms-2">{v.patient.blood_group}</span>}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="col-xl-8">
                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Vital Signs</h5>
                        </div>
                        <div className="card-body p-0">
                            {v.vital_signs.length === 0 ? (
                                <p className="text-muted mb-0 p-3">No vital signs recorded for this visit.</p>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table mb-0">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Time</th>
                                                <th>Temp</th>
                                                <th>BP</th>
                                                <th>Pulse</th>
                                                <th>Resp.</th>
                                                <th>SpO₂</th>
                                                <th>Weight</th>
                                                <th>Height</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {v.vital_signs.map((s) => (
                                                <tr key={s.id}>
                                                    <td className="pc-nowrap">
                                                        {formatDateTime(s.measured_at)}
                                                        <span className="d-block fs-12 text-muted">{s.recorded_by?.name ?? "—"}</span>
                                                    </td>
                                                    <td className="pc-nowrap">{val(s.temperature_c, " °C")}</td>
                                                    <td className="pc-nowrap">{bp(s)}</td>
                                                    <td className="pc-nowrap">{val(s.pulse_bpm, " bpm")}</td>
                                                    <td className="pc-nowrap">{val(s.respiratory_rate, "/min")}</td>
                                                    <td className="pc-nowrap">{val(s.oxygen_saturation, "%")}</td>
                                                    <td className="pc-nowrap">{val(s.weight_kg, " kg")}</td>
                                                    <td className="pc-nowrap">{val(s.height_cm, " cm")}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="card">
                        <div className="card-header">
                            <h5 className="card-title mb-0">Doctor Assignments</h5>
                        </div>
                        <div className="card-body p-0">
                            {v.assignments.length === 0 ? (
                                <p className="text-muted mb-0 p-3">No doctor assigned yet.</p>
                            ) : (
                                <ul className="list-group list-group-flush">
                                    {v.assignments.map((a) => (
                                        <li key={a.id} className="list-group-item d-flex justify-content-between align-items-start flex-wrap gap-2">
                                            <div>
                                                <span className="fw-medium text-dark">{a.doctor.user.name}</span>
                                                <span className="d-block fs-12 text-muted">
                                                    {formatDateTime(a.assigned_at)}
                                                    {a.assigned_by ? ` · by ${a.assigned_by.name}` : ""}
                                                    {a.notes ? ` · ${a.notes}` : ""}
                                                </span>
                                            </div>
                                            <span className={`badge badge-soft-${a.status === "assigned" ? "info" : a.status === "cancelled" ? "danger" : a.status === "completed" ? "success" : "secondary"}`}>
                                                {titleCase(a.status)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {actions.modals}
        </>
    );
};

export default VisitDetail;

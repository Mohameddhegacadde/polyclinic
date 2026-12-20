import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CheckInModal from "../../components/reception/CheckInModal";
import DoctorSelect from "../../components/reception/DoctorSelect";
import { VisitStatusBadge, VisitTypeBadge } from "../../components/reception/StatusBadge";
import { useVisitActions, VisitActionButtons } from "../../components/reception/useVisitActions";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import { usePermission } from "../../hooks/usePermission";
import { visitsApi } from "../../services/reception";
import { Visit } from "../../types/reception";
import { errorMessage } from "../../utils/apiError";
import { formatTime, sexLabel, timeAgo, waitingFor } from "../../utils/format";

/** Live list of patients in the clinic, oldest first. Refreshes every 30 seconds. */
const WaitingQueue = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermission();
    const actions = useVisitActions();
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [checkingIn, setCheckingIn] = useState(false);
    const [now, setNow] = useState(Date.now());

    const { data, isLoading, isFetching, isError, error, refetch, dataUpdatedAt } = useQuery({
        queryKey: ["visits", "queue", doctorId],
        queryFn: () => visitsApi.queue({ doctor_id: doctorId || undefined }),
        refetchInterval: 30_000,
    });

    // Keep the "waiting for" column ticking between refreshes.
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(t);
    }, []);

    const counts = data?.counts ?? { waiting: 0, assigned: 0, in_consultation: 0 };

    const columns: Column<Visit>[] = [
        { key: "pos", header: "#", className: "pc-nowrap", render: (v) => <span className="fw-bold">{(data?.visits.indexOf(v) ?? 0) + 1}</span> },
        {
            key: "patient",
            header: "Patient",
            render: (v) => (
                <div>
                    <span className="fw-medium text-dark">{v.patient?.full_name}</span>
                    <span className="d-block fs-12 text-muted">
                        {[v.patient?.patient_number, sexLabel(v.patient?.sex), v.patient?.age != null ? `${v.patient.age} yrs` : null].filter(Boolean).join(" · ")}
                    </span>
                </div>
            ),
        },
        { key: "type", header: "Type", render: (v) => <VisitTypeBadge type={v.visit_type} /> },
        {
            key: "arrived",
            header: "Arrived",
            className: "pc-nowrap",
            render: (v) => (
                <div>
                    {formatTime(v.visit_at)}
                    <span className="d-block fs-12 text-muted">waiting {waitingFor(v.visit_at, now)}</span>
                </div>
            ),
        },
        {
            key: "doctor",
            header: "Doctor",
            render: (v) =>
                v.current_assignment && v.status !== "waiting" ? (
                    <span className="text-dark">{v.current_assignment.doctor.user.name}</span>
                ) : (
                    <span className="text-warning fw-medium">Not assigned</span>
                ),
        },
        {
            key: "vitals",
            header: "Vitals",
            render: (v) => (v.latest_vitals ? <span className="badge badge-soft-success">Taken</span> : <span className="badge badge-soft-secondary">Not yet</span>),
        },
        { key: "status", header: "Status", render: (v) => <VisitStatusBadge status={v.status} /> },
        { key: "actions", header: "", className: "text-end", render: (v) => <VisitActionButtons visit={v} actions={actions} /> },
    ];

    return (
        <>
            <PageHeader
                title="Waiting Queue"
                crumbs={["Reception", "Waiting Queue"]}
                actions={
                    <>
                        <span className="fs-12 text-muted d-none d-md-inline">Updated {timeAgo(new Date(dataUpdatedAt || Date.now()).toISOString())}</span>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {hasPermission("manage visits") && (
                            <button type="button" className="btn btn-primary" onClick={() => setCheckingIn(true)}>
                                <i className="icon-log-in me-1" />
                                Check In Patient
                            </button>
                        )}
                    </>
                }
            />

            <div className="row">
                <div className="col-md-4 d-flex">
                    <StatCard label="Waiting for a Doctor" value={counts.waiting} icon="icon-hourglass" tone="warning" hint="Checked in, no doctor yet" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="Assigned to a Doctor" value={counts.assigned} icon="icon-stethoscope" tone="info" hint="Waiting to be seen" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="In Consultation" value={counts.in_consultation} icon="icon-activity" tone="primary" hint="With the doctor now" />
                </div>
            </div>

            <div className="card mt-4">
                <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                    <h5 className="card-title mb-0">Patients in the clinic</h5>
                    <div style={{ minWidth: 240 }}>
                        <DoctorSelect value={doctorId} onChange={setDoctorId} placeholder="All doctors" />
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.visits ?? []}
                        rowKey={(v) => v.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="The queue is empty"
                        emptyMessage={doctorId ? "No patients for this doctor right now." : "Checked-in patients will appear here."}
                        onRowClick={(v) => navigate(`/visits/${v.id}`)}
                    />
                </div>
            </div>

            {actions.modals}
            <CheckInModal open={checkingIn} onClose={() => setCheckingIn(false)} />
        </>
    );
};

export default WaitingQueue;

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { VisitStatusBadge, VisitTypeBadge } from "../../components/reception/StatusBadge";
import DataTable, { Column } from "../../components/ui/DataTable";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import { consultationsApi } from "../../services/clinical";
import { MyQueueVisit } from "../../types/clinical";
import { errorMessage } from "../../utils/apiError";
import { formatTime, sexLabel, waitingFor } from "../../utils/format";

const MyQueue = () => {
    const navigate = useNavigate();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(t);
    }, []);

    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["my-queue"],
        queryFn: consultationsApi.myQueue,
        refetchInterval: 30_000,
        retry: false,
    });

    const start = useMutation({
        mutationFn: (visitId: number) => consultationsApi.start(visitId),
        onSuccess: (c) => navigate(`/consultations/${c.id}`),
        onError: (err) => toast.error(errorMessage(err)),
    });

    const visits = data?.visits ?? [];
    const seeing = visits.filter((v) => v.status === "in_consultation").length;

    const columns: Column<MyQueueVisit>[] = [
        {
            key: "patient",
            header: "Patient",
            render: (v) => (
                <div>
                    <span className="fw-medium text-dark">{v.patient?.full_name}</span>
                    {v.active_allergies_count > 0 && (
                        <span className="badge badge-soft-danger ms-2" title="Has recorded allergies">
                            <i className="icon-triangle-alert me-1" />
                            Allergies
                        </span>
                    )}
                    <span className="d-block fs-12 text-muted">
                        {[v.patient?.patient_number, v.patient ? sexLabel(v.patient.sex) : null, v.patient?.age != null ? `${v.patient.age} yrs` : null].filter(Boolean).join(" · ")}
                    </span>
                </div>
            ),
        },
        { key: "type", header: "Type", render: (v) => <VisitTypeBadge type={v.visit_type} /> },
        { key: "complaint", header: "Complaint", render: (v) => v.chief_complaint || <span className="text-muted">—</span> },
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
            key: "vitals",
            header: "Vitals",
            render: (v) => (v.latest_vitals ? <span className="badge badge-soft-success">Taken</span> : <span className="badge badge-soft-secondary">Not yet</span>),
        },
        { key: "status", header: "Status", render: (v) => <VisitStatusBadge status={v.status} /> },
        {
            key: "actions",
            header: "",
            className: "text-end pc-nowrap",
            render: (v) => (
                <button
                    type="button"
                    className={`btn btn-sm ${v.consultation ? "btn-outline-primary" : "btn-primary"}`}
                    disabled={start.isPending}
                    onClick={(e) => {
                        e.stopPropagation();
                        start.mutate(v.id);
                    }}
                >
                    {start.isPending && start.variables === v.id && <span className="spinner-border spinner-border-sm me-1" />}
                    {v.consultation ? "Continue" : "Start Consultation"}
                </button>
            ),
        },
    ];

    if (isError)
        return (
            <>
                <PageHeader title="My Queue" crumbs={["Clinical", "My Queue"]} />
                <div className="card">
                    <EmptyState icon="icon-circle-alert" title="Queue unavailable" message={errorMessage(error)} />
                </div>
            </>
        );

    return (
        <>
            <PageHeader
                title="My Queue"
                crumbs={["Clinical", "My Queue"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        <Link to="/consultations" className="btn btn-white">
                            <i className="icon-notebook-pen me-1" />
                            My Consultations
                        </Link>
                    </>
                }
            />

            <div className="row">
                <div className="col-md-4 d-flex">
                    <StatCard label="Waiting for Me" value={visits.length - seeing} icon="icon-hourglass" tone="warning" hint="Assigned by reception" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="In Consultation" value={seeing} icon="icon-activity" tone="primary" hint="Started, not completed" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="Completed Today" value={data?.completed_today ?? 0} icon="icon-circle-check" tone="success" hint="Consultations signed today" />
                </div>
            </div>

            <div className="card mt-4">
                <div className="card-header">
                    <h5 className="card-title mb-0">Patients assigned to {data?.doctor.name ?? "me"}</h5>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={visits}
                        rowKey={(v) => v.id}
                        loading={isLoading}
                        emptyTitle="No patients waiting for you"
                        emptyMessage="Patients appear here when reception assigns them to you. The list refreshes every 30 seconds."
                        onRowClick={(v) => navigate(`/visits/${v.id}`)}
                    />
                </div>
            </div>
        </>
    );
};

export default MyQueue;

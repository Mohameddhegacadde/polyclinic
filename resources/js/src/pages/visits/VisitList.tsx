import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import CheckInModal from "../../components/reception/CheckInModal";
import DoctorSelect from "../../components/reception/DoctorSelect";
import { VISIT_STATUS_OPTIONS, VisitStatusBadge, VisitTypeBadge } from "../../components/reception/StatusBadge";
import { useVisitActions, VisitActionButtons } from "../../components/reception/useVisitActions";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { visitsApi } from "../../services/reception";
import { Visit } from "../../types/reception";
import { errorMessage } from "../../utils/apiError";
import { formatDateTime, localDate } from "../../utils/format";

const VisitList = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermission();
    const actions = useVisitActions();
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [dateFrom, setDateFrom] = useState(today);
    const [dateTo, setDateTo] = useState(today);
    const [status, setStatus] = useState("");
    const [visitType, setVisitType] = useState("");
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [checkingIn, setCheckingIn] = useState(false);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, date_from: dateFrom, date_to: dateTo, status, visit_type: visitType, doctor_id: doctorId || undefined };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["visits", "list", params],
        queryFn: () => visitsApi.list(params),
        placeholderData: keepPreviousData,
    });

    const reset = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };
    const hasFilters = !!(search || status || visitType || doctorId || dateFrom !== today || dateTo !== today);

    const columns: Column<Visit>[] = [
        { key: "number", header: "Visit No.", className: "pc-nowrap", render: (v) => <span className="fw-medium text-primary">{v.visit_number}</span> },
        { key: "date", header: "Date & Time", className: "pc-nowrap", render: (v) => formatDateTime(v.visit_at) },
        {
            key: "patient",
            header: "Patient",
            render: (v) => (
                <div>
                    <span className="fw-medium text-dark">{v.patient?.full_name}</span>
                    <span className="d-block fs-12 text-muted">{v.patient?.patient_number}</span>
                </div>
            ),
        },
        { key: "type", header: "Type", render: (v) => <VisitTypeBadge type={v.visit_type} /> },
        { key: "doctor", header: "Doctor", render: (v) => (v.current_assignment && v.status !== "waiting" ? v.current_assignment.doctor.user.name : <span className="text-muted">—</span>) },
        { key: "status", header: "Status", render: (v) => <VisitStatusBadge status={v.status} /> },
        { key: "actions", header: "", className: "text-end", render: (v) => <VisitActionButtons visit={v} actions={actions} /> },
    ];

    return (
        <>
            <PageHeader
                title="Patient Visits"
                crumbs={["Reception", "Patient Visits"]}
                actions={
                    <>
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

            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Patient, phone or visit no." value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-2 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">From</label>
                            <input type="date" className="form-control" value={dateFrom} max={dateTo || undefined} onChange={(e) => reset(setDateFrom)(e.target.value)} />
                        </div>
                        <div className="col-xl-2 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">To</label>
                            <input type="date" className="form-control" value={dateTo} min={dateFrom || undefined} onChange={(e) => reset(setDateTo)(e.target.value)} />
                        </div>
                        <div className="col-xl-2 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <select className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All statuses</option>
                                {VISIT_STATUS_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-xl-1 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">Type</label>
                            <select className="form-select" value={visitType} onChange={(e) => reset(setVisitType)(e.target.value)}>
                                <option value="">All</option>
                                <option value="walk_in">Walk-in</option>
                                <option value="appointment">Appointment</option>
                                <option value="follow_up">Follow-up</option>
                                <option value="emergency">Emergency</option>
                            </select>
                        </div>
                        <div className="col-xl-2 col-md-4">
                            <label className="form-label fs-13 mb-1">Doctor</label>
                            <DoctorSelect value={doctorId} onChange={reset(setDoctorId)} placeholder="All doctors" />
                        </div>
                    </div>
                    {hasFilters && (
                        <button
                            type="button"
                            className="btn btn-link btn-sm px-0 mt-2"
                            onClick={() => {
                                setSearch("");
                                setStatus("");
                                setVisitType("");
                                setDoctorId("");
                                setDateFrom(today);
                                setDateTo(today);
                                setPage(1);
                            }}
                        >
                            <i className="icon-x me-1" />
                            Reset to today
                        </button>
                    )}
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(v) => v.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle={hasFilters ? "No visits match your filters" : "No visits today yet"}
                        onRowClick={(v) => navigate(`/visits/${v.id}`)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>

            {actions.modals}
            <CheckInModal open={checkingIn} onClose={() => setCheckingIn(false)} />
        </>
    );
};

export default VisitList;

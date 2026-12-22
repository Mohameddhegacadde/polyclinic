import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConsultationStatusBadge } from "../../components/clinical/labels";
import DoctorSelect from "../../components/reception/DoctorSelect";
import DataTable, { Column } from "../../components/ui/DataTable";
import DateRangePicker from "../../components/ui/DateRangePicker";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { consultationsApi } from "../../services/clinical";
import { ConsultationSummary } from "../../types/clinical";
import { errorMessage } from "../../utils/apiError";
import { addDays, formatDateTime, localDate } from "../../utils/format";
import RowActions from "../../components/ui/RowActions";
import SearchSelect from "../../components/ui/SearchSelect";

const ConsultationList = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermission();
    const isDoctor = hasPermission("manage consultations");
    const today = localDate();
    const defaultFrom = addDays(today, -30);

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [dateFrom, setDateFrom] = useState(defaultFrom);
    const [dateTo, setDateTo] = useState(today);
    const [status, setStatus] = useState("");
    const [mine, setMine] = useState(isDoctor);
    const [doctorId, setDoctorId] = useState<number | "">("");
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, date_from: dateFrom, date_to: dateTo, status, mine: mine ? 1 : undefined, doctor_id: !mine && doctorId ? doctorId : undefined };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["consultations", "list", params],
        queryFn: () => consultationsApi.list(params),
        placeholderData: keepPreviousData,
    });

    const reset = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };
    const hasFilters = !!(search || status || doctorId || dateFrom !== defaultFrom || dateTo !== today || mine !== isDoctor);

    const columns: Column<ConsultationSummary>[] = [
        { key: "date", header: "Date", className: "pc-nowrap", render: (c) => formatDateTime(c.consultation_at) },
        {
            key: "patient",
            header: "Patient",
            render: (c) => (
                <div>
                    <span className="fw-medium text-dark">{c.visit?.patient.full_name}</span>
                    <span className="d-block fs-12 text-muted">
                        {c.visit?.patient.patient_number} · {c.visit?.visit_number}
                    </span>
                </div>
            ),
        },
        { key: "doctor", header: "Doctor", render: (c) => c.doctor.user.name },
        {
            key: "diagnoses",
            header: "Diagnosis",
            render: (c) => (c.diagnoses.length ? c.diagnoses.map((d) => d.diagnosis_name).join(", ") : <span className="text-muted">—</span>),
        },
        { key: "rx", header: "Medicines", className: "text-center", render: (c) => c.prescription_items_count || <span className="text-muted">—</span> },
        { key: "status", header: "Status", render: (c) => <ConsultationStatusBadge status={c.status} /> },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (c) => <RowActions actions={[{ label: "Open consultation", icon: "icon-eye", onClick: () => navigate(`/consultations/${c.id}`) }]} />,
        },
    ];

    return (
        <>
            <PageHeader
                title="Consultations"
                crumbs={["Clinical", "Consultations"]}
                actions={
                    <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                        <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                    </button>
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
                                <input type="search" className="form-control" placeholder="Patient, patient no. or visit no." value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Date range</label>
                            <DateRangePicker from={dateFrom} to={dateTo} max={localDate()} onChange={(a, b) => { reset(setDateFrom)(a); reset(setDateTo)(b); }} />
                        </div>
                        <div className="col-xl-2 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All</option>
                                <option value="draft">In progress</option>
                                <option value="signed">Completed</option>
                            </SearchSelect>
                        </div>
                        <div className="col-xl-3 col-md-8">
                            <label className="form-label fs-13 mb-1">Doctor</label>
                            <div className="d-flex gap-2 align-items-center">
                                {isDoctor && (
                                    <div className="form-check form-switch mb-0 flex-shrink-0">
                                        <input id="cl-mine" className="form-check-input" type="checkbox" checked={mine} onChange={(e) => reset(setMine)(e.target.checked)} />
                                        <label className="form-check-label fs-13" htmlFor="cl-mine">
                                            Only mine
                                        </label>
                                    </div>
                                )}
                                {!mine && (
                                    <div className="flex-grow-1">
                                        <DoctorSelect value={doctorId} onChange={reset(setDoctorId)} placeholder="All doctors" />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    {hasFilters && (
                        <button
                            type="button"
                            className="btn btn-link btn-sm px-0 mt-2"
                            onClick={() => {
                                setSearch("");
                                setStatus("");
                                setDoctorId("");
                                setMine(isDoctor);
                                setDateFrom(defaultFrom);
                                setDateTo(today);
                                setPage(1);
                            }}
                        >
                            <i className="icon-x me-1" />
                            Reset filters
                        </button>
                    )}
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(c) => c.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No consultations found"
                        emptyMessage={hasFilters ? "Try a wider date range or clear the filters." : "Consultations from the last 30 days appear here."}
                        onRowClick={(c) => navigate(`/consultations/${c.id}`)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
        </>
    );
};

export default ConsultationList;

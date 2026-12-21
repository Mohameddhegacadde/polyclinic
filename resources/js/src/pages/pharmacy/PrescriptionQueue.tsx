import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PrescriptionStatusBadge } from "../../components/clinical/labels";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import StatCard from "../../components/ui/StatCard";
import { useDebounce } from "../../hooks/useDebounce";
import { pharmacyApi } from "../../services/pharmacy";
import { QueueRx } from "../../types/pharmacy";
import { errorMessage } from "../../utils/apiError";
import { sexLabel, timeAgo } from "../../utils/format";
import SearchSelect from "../../components/ui/SearchSelect";

/** Pharmacist's inbox: prescriptions waiting to be dispensed, oldest first. */
const PrescriptionQueue = () => {
    const navigate = useNavigate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["pharmacy", "queue", params],
        queryFn: () => pharmacyApi.queue(params),
        placeholderData: keepPreviousData,
        refetchInterval: 30_000,
    });

    const rows = data?.data ?? [];
    const waiting = rows.filter((r) => r.status === "pending").length;
    const partial = rows.filter((r) => r.status === "partially_dispensed").length;

    const columns: Column<QueueRx>[] = [
        { key: "no", header: "Prescription", className: "pc-nowrap", render: (r) => <span className="fw-medium text-primary">{r.prescription_number}</span> },
        {
            key: "patient",
            header: "Patient",
            render: (r) => {
                const p = r.consultation.visit.patient;
                return (
                    <div>
                        <span className="fw-medium text-dark">{p.full_name}</span>
                        {r.has_allergies && (
                            <span className="badge badge-soft-danger ms-2" title="Active allergies recorded">
                                <i className="icon-triangle-alert me-1" />
                                Allergy
                            </span>
                        )}
                        <span className="d-block fs-12 text-muted">
                            {p.patient_number} · {sexLabel(p.sex)}
                        </span>
                    </div>
                );
            },
        },
        { key: "doctor", header: "Doctor", render: (r) => r.consultation.doctor.user.name },
        { key: "items", header: "Items", className: "text-center", render: (r) => r.items_count },
        { key: "waiting", header: "Waiting", className: "pc-nowrap", render: (r) => (r.submitted_at ? timeAgo(r.submitted_at) : "—") },
        { key: "status", header: "Status", render: (r) => <PrescriptionStatusBadge status={r.status} /> },
        {
            key: "go",
            header: "",
            className: "text-end pc-nowrap",
            render: (r) => (
                <button type="button" className="btn btn-sm btn-primary" onClick={(e) => { e.stopPropagation(); navigate(`/pharmacy/queue/${r.id}`); }}>
                    {r.status === "partially_dispensed" ? "Continue" : "Dispense"}
                </button>
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Prescription Queue"
                crumbs={["Pharmacy", "Prescription Queue"]}
                actions={
                    <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                        <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                    </button>
                }
            />

            <div className="row">
                <div className="col-md-4 d-flex">
                    <StatCard label="In the Queue" value={data?.total ?? 0} icon="icon-pill" tone="primary" hint="Open prescriptions" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="New (this page)" value={waiting} icon="icon-hourglass" tone="warning" hint="Nothing dispensed yet" />
                </div>
                <div className="col-md-4 d-flex">
                    <StatCard label="Partly Dispensed (this page)" value={partial} icon="icon-package-check" tone="purple" hint="Balance still owed" />
                </div>
            </div>

            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-7">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Prescription no. or patient" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-5">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                                <option value="">All open</option>
                                <option value="pending">New</option>
                                <option value="partially_dispensed">Partly dispensed</option>
                            </SearchSelect>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={rows}
                        rowKey={(r) => r.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="The queue is clear"
                        emptyMessage="New prescriptions appear here as soon as a doctor completes a consultation."
                        onRowClick={(r) => navigate(`/pharmacy/queue/${r.id}`)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
        </>
    );
};

export default PrescriptionQueue;

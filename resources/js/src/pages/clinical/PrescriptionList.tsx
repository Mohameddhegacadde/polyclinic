import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { medicineLabel, PRESCRIPTION_STATUS_OPTIONS, PrescriptionStatusBadge, ROUTES } from "../../components/clinical/labels";
import ReasonModal from "../../components/reception/ReasonModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import DateRangePicker from "../../components/ui/DateRangePicker";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { prescriptionsApi } from "../../services/clinical";
import { Prescription } from "../../types/clinical";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatDateTime, formatNumber, localDate } from "../../utils/format";
import RowActions from "../../components/ui/RowActions";
import SearchSelect from "../../components/ui/SearchSelect";

const PrescriptionList = () => {
    const { hasPermission } = usePermission();
    const isDoctor = hasPermission("create prescriptions");
    const today = localDate();
    const defaultFrom = addDays(today, -30);

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [dateFrom, setDateFrom] = useState(defaultFrom);
    const [dateTo, setDateTo] = useState(today);
    const [mine, setMine] = useState(isDoctor);
    const [openId, setOpenId] = useState<number | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status, date_from: dateFrom, date_to: dateTo, mine: mine ? 1 : undefined };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["prescriptions", "list", params],
        queryFn: () => prescriptionsApi.list(params),
        placeholderData: keepPreviousData,
    });

    const reset = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };
    const hasFilters = !!(search || status || dateFrom !== defaultFrom || dateTo !== today || mine !== isDoctor);

    const columns: Column<Prescription>[] = [
        { key: "number", header: "Prescription No.", className: "pc-nowrap", render: (p) => <span className="fw-medium text-primary">{p.prescription_number}</span> },
        { key: "date", header: "Prescribed", className: "pc-nowrap", render: (p) => formatDateTime(p.submitted_at ?? p.prescribed_at) },
        {
            key: "patient",
            header: "Patient",
            render: (p) => (
                <div>
                    <span className="fw-medium text-dark">{p.consultation?.visit.patient.full_name}</span>
                    <span className="d-block fs-12 text-muted">{p.consultation?.visit.patient.patient_number}</span>
                </div>
            ),
        },
        { key: "doctor", header: "Doctor", render: (p) => p.consultation?.doctor.user.name },
        { key: "items", header: "Items", className: "text-center", render: (p) => p.items_count ?? "—" },
        { key: "status", header: "Status", render: (p) => <PrescriptionStatusBadge status={p.status} /> },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (p) => <RowActions actions={[{ label: "View prescription", icon: "icon-eye", onClick: () => setOpenId(p.id) }]} />,
        },
    ];

    return (
        <>
            <PageHeader
                title="Prescriptions"
                crumbs={["Clinical", "Prescriptions"]}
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
                                <input type="search" className="form-control" placeholder="Prescription no. or patient" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Date range</label>
                            <DateRangePicker from={dateFrom} to={dateTo} max={localDate()} onChange={(a, b) => { reset(setDateFrom)(a); reset(setDateTo)(b); }} />
                        </div>
                        <div className="col-xl-2 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="">All statuses</option>
                                {PRESCRIPTION_STATUS_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </SearchSelect>
                        </div>
                        {isDoctor && (
                            <div className="col-xl-3 col-md-4 col-6">
                                <div className="form-check form-switch mb-2">
                                    <input id="rx-mine" className="form-check-input" type="checkbox" checked={mine} onChange={(e) => reset(setMine)(e.target.checked)} />
                                    <label className="form-check-label fs-13" htmlFor="rx-mine">
                                        Only my prescriptions
                                    </label>
                                </div>
                            </div>
                        )}
                    </div>
                    {hasFilters && (
                        <button
                            type="button"
                            className="btn btn-link btn-sm px-0 mt-2"
                            onClick={() => {
                                setSearch("");
                                setStatus("");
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
                        rowKey={(p) => p.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No prescriptions found"
                        emptyMessage="A prescription appears here once the doctor completes the consultation."
                        onRowClick={(p) => setOpenId(p.id)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>

            <PrescriptionDetailModal id={openId} onClose={() => setOpenId(null)} />
        </>
    );
};

const PrescriptionDetailModal = ({ id, onClose }: { id: number | null; onClose: () => void }) => {
    const queryClient = useQueryClient();
    const { hasPermission } = usePermission();
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState<string>();

    const { data: p, isLoading, isError, error } = useQuery({
        queryKey: ["prescriptions", "detail", id],
        queryFn: () => prescriptionsApi.get(id!),
        enabled: id !== null,
    });

    const cancel = useMutation({
        mutationFn: (reason: string) => prescriptionsApi.cancel(id!, reason),
        onSuccess: () => {
            toast.success("Prescription cancelled");
            setCancelling(false);
            queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setCancelError(f.reason);
            if (!f.reason) toast.error(errorMessage(err));
        },
    });

    const canCancel = !!p?.is_own && p.status === "pending" && hasPermission("create prescriptions");

    return (
        <>
            <Modal
                open={id !== null && !cancelling}
                title={p ? `Prescription ${p.prescription_number}` : "Prescription"}
                size="lg"
                onClose={onClose}
                footer={
                    <>
                        {canCancel && (
                            <button
                                type="button"
                                className="btn btn-outline-danger me-auto"
                                onClick={() => {
                                    setCancelError(undefined);
                                    setCancelling(true);
                                }}
                            >
                                Cancel Prescription
                            </button>
                        )}
                        {p && hasPermission("view consultations") && (
                            <Link to={`/consultations/${p.consultation_id}`} className="btn btn-white">
                                Open Consultation
                            </Link>
                        )}
                        <button type="button" className="btn btn-primary" onClick={onClose}>
                            Close
                        </button>
                    </>
                }
            >
                {isLoading ? (
                    <PageLoader />
                ) : isError || !p ? (
                    <p className="text-danger mb-0">{errorMessage(error)}</p>
                ) : (
                    <>
                        <div className="row fs-14 mb-3 g-2">
                            <div className="col-sm-6">
                                <span className="d-block fs-12 text-muted">Patient</span>
                                <span className="fw-medium text-dark">{p.consultation?.visit.patient.full_name}</span>
                                <span className="fs-12 text-muted"> · {p.consultation?.visit.patient.patient_number}</span>
                            </div>
                            <div className="col-sm-6">
                                <span className="d-block fs-12 text-muted">Doctor</span>
                                {p.consultation?.doctor.user.name}
                            </div>
                            <div className="col-sm-6">
                                <span className="d-block fs-12 text-muted">Prescribed</span>
                                {formatDateTime(p.submitted_at ?? p.prescribed_at)}
                            </div>
                            <div className="col-sm-6">
                                <span className="d-block fs-12 text-muted">Status</span>
                                <PrescriptionStatusBadge status={p.status} />
                            </div>
                            {p.status === "cancelled" && (
                                <div className="col-12">
                                    <span className="d-block fs-12 text-muted">Cancelled</span>
                                    {formatDateTime(p.cancelled_at)} by {p.cancelled_by?.name ?? "—"} — {p.cancel_reason}
                                </div>
                            )}
                        </div>
                        <div className="table-responsive border rounded">
                            <table className="table mb-0">
                                <thead className="table-light">
                                    <tr>
                                        <th>Medicine</th>
                                        <th>Dose</th>
                                        <th>Frequency</th>
                                        <th>Duration</th>
                                        <th className="text-end">Qty</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(p.items ?? []).map((it) => (
                                        <tr key={it.id}>
                                            <td>
                                                <span className="fw-medium text-dark">{medicineLabel(it.medicine)}</span>
                                                <span className="d-block fs-12 text-muted">
                                                    {ROUTES[it.route ?? ""] ?? it.route}
                                                    {it.instructions ? ` · ${it.instructions}` : ""}
                                                </span>
                                            </td>
                                            <td>{it.dose}</td>
                                            <td>{it.frequency}</td>
                                            <td>{it.duration}</td>
                                            <td className="text-end pc-nowrap">
                                                {formatNumber(Number(it.quantity_prescribed))} {it.medicine.unit?.abbreviation}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </Modal>

            <ReasonModal
                open={cancelling}
                title="Cancel Prescription"
                description="The pharmacy has not started this prescription. Cancelling withdraws it; if nothing else is open the visit is closed."
                confirmLabel="Cancel Prescription"
                submitting={cancel.isPending}
                error={cancelError}
                onClose={() => setCancelling(false)}
                onConfirm={(reason) => cancel.mutate(reason)}
            />
        </>
    );
};

export default PrescriptionList;

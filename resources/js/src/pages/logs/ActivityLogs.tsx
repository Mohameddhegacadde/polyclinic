import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { logsApi } from "../../services/logs";
import { IApiResponse } from "../../types";
import { formatDateTime, titleCase } from "../../utils/format";

interface ActivityLog {
    id: number;
    log_name: string | null;
    description: string;
    event: string | null;
    subject_type: string | null;
    subject_id: number | null;
    causer?: { id: number; name: string; email: string } | null;
    properties: Record<string, any> | null;
    created_at: string;
}

const EVENT_TONES: Record<string, string> = {
    created: "success",
    updated: "info",
    deleted: "danger",
    force_deleted: "danger",
    restored: "purple",
    login: "primary",
    logout: "secondary",
};

const eventOf = (log: ActivityLog) => log.event ?? log.properties?.event ?? null;

const EventBadge = ({ event }: { event: string | null }) =>
    event ? <span className={`badge badge-soft-${EVENT_TONES[event] ?? "secondary"}`}>{titleCase(event)}</span> : <span className="text-muted">—</span>;

const shortType = (type: string | null) => (type ? type.split("\\").pop() : null);

const ActivityLogs = () => {
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [logName, setLogName] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [selected, setSelected] = useState<ActivityLog | null>(null);
    const debouncedSearch = useDebounce(search);

    const params = {
        page,
        per_page: 15,
        ...(debouncedSearch && { search_term: debouncedSearch, search_fields: "description,log_name,event" }),
        ...(logName && { log_name: logName }),
        ...(dateFrom && { date_from: dateFrom }),
        ...(dateTo && { date_to: dateTo }),
    };

    const { data, isLoading, isFetching, isError, error, refetch } = useQuery<IApiResponse<ActivityLog>>({
        queryKey: ["logs", params],
        queryFn: () => logsApi.getAll(params),
        placeholderData: keepPreviousData,
    });

    const { data: logTypes = [] } = useQuery<string[]>({
        queryKey: ["logs", "types"],
        queryFn: () => logsApi.getLogTypes(),
        staleTime: 5 * 60_000,
    });

    const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };

    const hasFilters = !!(search || logName || dateFrom || dateTo);

    const columns: Column<ActivityLog>[] = [
        { key: "date", header: "Date & Time", className: "pc-nowrap", render: (l) => formatDateTime(l.created_at) },
        { key: "user", header: "User", render: (l) => (l.causer ? <span className="fw-medium text-dark">{l.causer.name}</span> : <span className="text-muted">System / Guest</span>) },
        { key: "description", header: "Description", render: (l) => l.description },
        { key: "module", header: "Module", render: (l) => (l.log_name ? <span className="badge bg-light text-dark border">{titleCase(l.log_name)}</span> : "—") },
        { key: "event", header: "Event", render: (l) => <EventBadge event={eventOf(l)} /> },
        { key: "ip", header: "IP Address", className: "pc-nowrap", render: (l) => l.properties?.ip ?? "—" },
    ];

    return (
        <>
            <PageHeader
                title="Activity Logs"
                crumbs={["Administration", "Activity Logs"]}
                actions={
                    <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                        <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                    </button>
                }
            />

            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Description, module or event" value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-lg-2 col-md-6">
                            <label className="form-label fs-13 mb-1">Module</label>
                            <select className="form-select" value={logName} onChange={(e) => resetPage(setLogName)(e.target.value)}>
                                <option value="">All modules</option>
                                {logTypes.map((t) => (
                                    <option key={t} value={t}>
                                        {titleCase(t)}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-lg-2 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">From</label>
                            <input type="date" className="form-control" value={dateFrom} max={dateTo || undefined} onChange={(e) => resetPage(setDateFrom)(e.target.value)} />
                        </div>
                        <div className="col-lg-2 col-md-4 col-6">
                            <label className="form-label fs-13 mb-1">To</label>
                            <input type="date" className="form-control" value={dateTo} min={dateFrom || undefined} onChange={(e) => resetPage(setDateTo)(e.target.value)} />
                        </div>
                        <div className="col-lg-2 col-md-4">
                            <button
                                type="button"
                                className="btn btn-white w-100"
                                disabled={!hasFilters}
                                onClick={() => {
                                    setSearch("");
                                    setLogName("");
                                    setDateFrom("");
                                    setDateTo("");
                                    setPage(1);
                                }}
                            >
                                <i className="icon-x me-1" />
                                Clear
                            </button>
                        </div>
                    </div>
                </div>

                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(l) => l.id}
                        loading={isLoading}
                        error={isError ? (error as any)?.message ?? "Request failed" : null}
                        emptyTitle={hasFilters ? "No logs match your filters" : "No activity recorded yet"}
                        onRowClick={setSelected}
                        footer={
                            data && (
                                <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />
                            )
                        }
                    />
                </div>
            </div>

            <Modal open={!!selected} title="Activity Details" onClose={() => setSelected(null)} size="lg">
                {selected && (
                    <>
                        <dl className="row mb-3">
                            <dt className="col-sm-3">Date & Time</dt>
                            <dd className="col-sm-9">{formatDateTime(selected.created_at)}</dd>
                            <dt className="col-sm-3">User</dt>
                            <dd className="col-sm-9">{selected.causer ? `${selected.causer.name} (${selected.causer.email})` : "System / Guest"}</dd>
                            <dt className="col-sm-3">Description</dt>
                            <dd className="col-sm-9">{selected.description}</dd>
                            <dt className="col-sm-3">Module / Event</dt>
                            <dd className="col-sm-9">
                                {titleCase(selected.log_name) || "—"} · <EventBadge event={eventOf(selected)} />
                            </dd>
                            <dt className="col-sm-3">Record</dt>
                            <dd className="col-sm-9">{selected.subject_type ? `${shortType(selected.subject_type)} #${selected.subject_id}` : "—"}</dd>
                        </dl>
                        <h6 className="mb-2">Details</h6>
                        <pre className="pc-json mb-0">{JSON.stringify(selected.properties ?? {}, null, 2)}</pre>
                    </>
                )}
            </Modal>
        </>
    );
};

export default ActivityLogs;

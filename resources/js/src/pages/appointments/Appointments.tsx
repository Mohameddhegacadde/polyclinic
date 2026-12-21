import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import AppointmentFormModal from "../../components/reception/AppointmentFormModal";
import DoctorSelect from "../../components/reception/DoctorSelect";
import ReasonModal from "../../components/reception/ReasonModal";
import { APPOINTMENT_STATUS_OPTIONS, AppointmentStatusBadge } from "../../components/reception/StatusBadge";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { appointmentsApi } from "../../services/reception";
import { Appointment } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatLongDate, formatTime, localDate } from "../../utils/format";
import DatePicker from "../../components/ui/DatePicker";
import SearchSelect from "../../components/ui/SearchSelect";

type Action = "confirm" | "no-show" | "check-in";

const Appointments = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage appointments");
    const canCheckIn = canManage && hasPermission("manage visits");
    const today = localDate();

    const [date, setDate] = useState(today);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [booking, setBooking] = useState(false);
    const [editing, setEditing] = useState<Appointment | null>(null);
    const [cancelling, setCancelling] = useState<Appointment | null>(null);
    const [cancelError, setCancelError] = useState<string>();
    const [busyId, setBusyId] = useState<number | null>(null);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 25, q, status, doctor_id: doctorId || undefined, date_from: date, date_to: date };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["appointments", "list", params],
        queryFn: () => appointmentsApi.list(params),
        placeholderData: keepPreviousData,
    });

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["appointments"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    };

    const action = useMutation({
        mutationFn: async ({ type, appt }: { type: Action; appt: Appointment }) => {
            setBusyId(appt.id);
            if (type === "confirm") return { type, result: await appointmentsApi.confirm(appt.id) };
            if (type === "no-show") return { type, result: await appointmentsApi.noShow(appt.id) };
            return { type, result: await appointmentsApi.checkIn(appt.id) };
        },
        onSuccess: ({ type, result }) => {
            invalidate();
            if (type === "check-in") {
                queryClient.invalidateQueries({ queryKey: ["visits"] });
                const r = result as { visit_id: number; visit_number: string };
                toast.success(`Checked in · visit ${r.visit_number}`, { action: { label: "Open", onClick: () => navigate(`/visits/${r.visit_id}`) } });
            } else {
                toast.success(type === "confirm" ? "Appointment confirmed" : "Marked as no-show");
            }
        },
        onError: (err) => {
            const f = fieldErrors(err);
            toast.error(Object.values(f)[0] || errorMessage(err));
        },
        onSettled: () => setBusyId(null),
    });

    const cancel = useMutation({
        mutationFn: (reason: string) => appointmentsApi.cancel(cancelling!.id, reason),
        onSuccess: () => {
            toast.success("Appointment cancelled");
            invalidate();
            setCancelling(null);
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setCancelError(f.reason);
            if (!f.reason) toast.error(Object.values(f)[0] || errorMessage(err));
        },
    });

    const reset = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };
    const goTo = (d: string) => reset(setDate)(d);

    const pending = (a: Appointment) => a.status === "booked" || a.status === "confirmed";
    const started = (a: Appointment) => new Date(a.scheduled_at).getTime() <= Date.now();

    const columns: Column<Appointment>[] = [
        {
            key: "time",
            header: "Time",
            className: "pc-nowrap",
            render: (a) => (
                <div>
                    <span className="fw-bold text-dark">{formatTime(a.scheduled_at)}</span>
                    <span className="d-block fs-12 text-muted">
                        to {formatTime(a.ends_at)} · {a.duration_minutes} min
                    </span>
                </div>
            ),
        },
        {
            key: "patient",
            header: "Patient",
            render: (a) => (
                <div>
                    <span className="fw-medium text-dark">{a.patient?.full_name}</span>
                    <span className="d-block fs-12 text-muted">{[a.patient?.patient_number, a.patient?.phone].filter(Boolean).join(" · ")}</span>
                </div>
            ),
        },
        { key: "doctor", header: "Doctor", render: (a) => a.doctor?.user.name ?? "—" },
        { key: "reason", header: "Reason", render: (a) => a.reason || <span className="text-muted">—</span> },
        {
            key: "status",
            header: "Status",
            render: (a) => (
                <div>
                    <AppointmentStatusBadge status={a.status} />
                    {a.visit && <span className="d-block fs-12 text-muted mt-1">{a.visit.visit_number}</span>}
                </div>
            ),
        },
        {
            key: "actions",
            header: "",
            className: "text-end",
            render: (a) => {
                const busy = busyId === a.id;
                return (
                    <div className="d-flex gap-1 justify-content-end flex-wrap" onClick={(e) => e.stopPropagation()}>
                        {a.visit && (
                            <button type="button" className="btn btn-sm btn-white" onClick={() => navigate(`/visits/${a.visit!.id}`)}>
                                Open visit
                            </button>
                        )}
                        {canCheckIn && pending(a) && date === today && (
                            <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => action.mutate({ type: "check-in", appt: a })} title="Patient arrived: open a visit">
                                <i className="icon-log-in me-1" />
                                Check In
                            </button>
                        )}
                        {canManage && a.status === "booked" && (
                            <button type="button" className="btn btn-sm btn-white" disabled={busy} onClick={() => action.mutate({ type: "confirm", appt: a })} title="Confirm appointment">
                                <i className="icon-check" />
                                <span className="d-none d-xxl-inline ms-1">Confirm</span>
                            </button>
                        )}
                        {canManage && pending(a) && !started(a) && (
                            <button type="button" className="btn btn-sm btn-white" disabled={busy} onClick={() => setEditing(a)} title="Reschedule" aria-label="Reschedule">
                                <i className="icon-calendar-clock" />
                            </button>
                        )}
                        {canManage && pending(a) && started(a) && (
                            <button type="button" className="btn btn-sm btn-white" disabled={busy} onClick={() => action.mutate({ type: "no-show", appt: a })} title="Mark as no-show">
                                <i className="icon-user-x" />
                                <span className="d-none d-xxl-inline ms-1">No-show</span>
                            </button>
                        )}
                        {canManage && pending(a) && (
                            <button
                                type="button"
                                className="btn btn-sm btn-white text-danger"
                                disabled={busy}
                                onClick={() => {
                                    setCancelError(undefined);
                                    setCancelling(a);
                                }}
                                title="Cancel appointment"
                                aria-label="Cancel appointment"
                            >
                                <i className="icon-circle-x" />
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    const hasFilters = !!(search || status || doctorId);

    return (
        <>
            <PageHeader
                title="Appointments"
                crumbs={["Reception", "Appointments"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {canManage && (
                            <button type="button" className="btn btn-primary" onClick={() => setBooking(true)}>
                                <i className="icon-calendar-plus me-1" />
                                Book Appointment
                            </button>
                        )}
                    </>
                }
            />

            <div className="card">
                <div className="card-header">
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                        <div className="d-flex align-items-center gap-2">
                            <button type="button" className="btn btn-icon btn-sm btn-white" onClick={() => goTo(addDays(date, -1))} aria-label="Previous day">
                                <i className="icon-chevron-left" />
                            </button>
                            <h5 className="mb-0">{formatLongDate(date)}</h5>
                            <button type="button" className="btn btn-icon btn-sm btn-white" onClick={() => goTo(addDays(date, 1))} aria-label="Next day">
                                <i className="icon-chevron-right" />
                            </button>
                            {date !== today && (
                                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => goTo(today)}>
                                    Today
                                </button>
                            )}
                        </div>
                        <DatePicker className="pc-date-nav" value={date} onChange={(v) => v && goTo(v)} aria-label="Pick a date" />
                    </div>
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-4 col-md-6">
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Patient, phone or appointment no." value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-6">
                            <DoctorSelect value={doctorId} onChange={reset(setDoctorId)} placeholder="All doctors" />
                        </div>
                        <div className="col-lg-3 col-md-6">
                            <SearchSelect className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status">
                                <option value="">All statuses</option>
                                {APPOINTMENT_STATUS_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </SearchSelect>
                        </div>
                        <div className="col-lg-2 col-md-6">
                            <button
                                type="button"
                                className="btn btn-white w-100"
                                disabled={!hasFilters}
                                onClick={() => {
                                    setSearch("");
                                    setStatus("");
                                    setDoctorId("");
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
                        rowKey={(a) => a.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle={hasFilters ? "No appointments match your filters" : "No appointments on this day"}
                        emptyMessage={!hasFilters && canManage ? "Use “Book Appointment” to schedule one." : undefined}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>

            <AppointmentFormModal open={booking} defaultDate={date} onClose={() => setBooking(false)} />
            <AppointmentFormModal open={!!editing} appointment={editing} onClose={() => setEditing(null)} />
            <ReasonModal
                open={!!cancelling}
                title="Cancel Appointment"
                description={cancelling ? `Cancel ${cancelling.appointment_number} for ${cancelling.patient?.full_name} at ${formatTime(cancelling.scheduled_at)}?` : undefined}
                confirmLabel="Cancel Appointment"
                submitting={cancel.isPending}
                error={cancelError}
                onClose={() => setCancelling(null)}
                onConfirm={(reason) => {
                    setCancelError(undefined);
                    cancel.mutate(reason);
                }}
            />
        </>
    );
};

export default Appointments;

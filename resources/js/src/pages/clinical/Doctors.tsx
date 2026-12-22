import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import DataTable, { Column } from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import { usePermission } from "../../hooks/usePermission";
import { doctorsAdminApi } from "../../services/clinical";
import { DoctorProfile, DoctorSchedule } from "../../types/clinical";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { formatMoney } from "../../utils/format";
import TimePicker from "../../components/ui/TimePicker";
import SearchSelect from "../../components/ui/SearchSelect";

/** ISO weekdays, as the API stores them (1 = Monday). */
const WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hhmm = (t: string) => t.slice(0, 5);

const scheduleSummary = (schedules: DoctorSchedule[]) => {
    if (!schedules.length) return null;
    const byTime = new Map<string, number[]>();
    [...schedules]
        .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time))
        .forEach((s) => {
            const key = `${hhmm(s.start_time)}–${hhmm(s.end_time)}`;
            byTime.set(key, [...(byTime.get(key) ?? []), s.weekday]);
        });
    return [...byTime.entries()].map(([time, days]) => `${days.map((d) => WEEKDAYS[d]).join(", ")} ${time}`);
};

const Doctors = () => {
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage doctors");
    const [editing, setEditing] = useState<DoctorProfile | "new" | null>(null);
    const [scheduling, setScheduling] = useState<DoctorProfile | null>(null);

    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["doctors", "admin"], queryFn: doctorsAdminApi.list });

    const columns: Column<DoctorProfile>[] = [
        {
            key: "name",
            header: "Doctor",
            render: (d) => (
                <div>
                    <span className="fw-medium text-dark">{d.user.name}</span>
                    <span className="d-block fs-12 text-muted">{d.specialization || "General practice"}</span>
                </div>
            ),
        },
        { key: "license", header: "License No.", render: (d) => d.license_number || <span className="text-muted">—</span> },
        { key: "fee", header: "Fee", className: "text-end pc-nowrap", render: (d) => formatMoney(Number(d.consultation_fee)) },
        {
            key: "hours",
            header: "Working Hours",
            render: (d) => {
                const lines = scheduleSummary(d.schedules);
                return lines ? (
                    <div className="fs-13">
                        {lines.map((l) => (
                            <div key={l}>{l}</div>
                        ))}
                    </div>
                ) : (
                    <span className="text-muted fs-13">Not set (any time)</span>
                );
            },
        },
        { key: "today", header: "Today", className: "pc-nowrap", render: (d) => <span className="fs-13">{d.waiting_count} waiting · {d.consultations_today} seen</span> },
        {
            key: "status",
            header: "Status",
            render: (d) =>
                d.user.status !== "active" ? (
                    <span className="badge badge-soft-secondary">Account inactive</span>
                ) : d.is_available ? (
                    <span className="badge badge-soft-success">Available</span>
                ) : (
                    <span className="badge badge-soft-warning">Unavailable</span>
                ),
        },
        ...(canManage
            ? [
                  {
                      key: "actions",
                      header: "",
                      className: "text-end pc-nowrap",
                      render: (d: DoctorProfile) => (
                          <>
                              <button type="button" className="btn btn-sm btn-white me-1" onClick={() => setScheduling(d)}>
                                  <i className="icon-clock me-1" />
                                  Hours
                              </button>
                              <button type="button" className="btn btn-sm btn-white" onClick={() => setEditing(d)} aria-label={`Edit ${d.user.name}`}>
                                  <i className="icon-square-pen" />
                              </button>
                          </>
                      ),
                  },
              ]
            : []),
    ];

    return (
        <>
            <PageHeader
                title="Doctors"
                crumbs={["Clinical", "Doctors"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {canManage && (
                            <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                                <i className="icon-plus me-1" />
                                Add Doctor Profile
                            </button>
                        )}
                    </>
                }
            />
            <div className="card">
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data ?? []}
                        rowKey={(d) => d.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No doctor profiles yet"
                        emptyMessage={canManage ? "Create a user with the Doctor role, then add a doctor profile for it." : undefined}
                    />
                </div>
            </div>

            <DoctorFormModal doctor={editing} onClose={() => setEditing(null)} />
            <ScheduleModal doctor={scheduling} onClose={() => setScheduling(null)} />
        </>
    );
};

const DoctorFormModal = ({ doctor, onClose }: { doctor: DoctorProfile | "new" | null; onClose: () => void }) => {
    const queryClient = useQueryClient();
    const isNew = doctor === "new";
    const [form, setForm] = useState({ user_id: "", license_number: "", specialization: "", consultation_fee: "0", is_available: true });
    const [errors, setErrors] = useState<Record<string, string>>({});

    const candidates = useQuery({ queryKey: ["doctors", "candidates"], queryFn: doctorsAdminApi.candidates, enabled: isNew });

    useEffect(() => {
        if (!doctor) return;
        setErrors({});
        setForm(
            doctor === "new"
                ? { user_id: "", license_number: "", specialization: "", consultation_fee: "0", is_available: true }
                : {
                      user_id: String(doctor.user_id),
                      license_number: doctor.license_number ?? "",
                      specialization: doctor.specialization ?? "",
                      consultation_fee: String(Number(doctor.consultation_fee)),
                      is_available: doctor.is_available,
                  }
        );
    }, [doctor]);

    const save = useMutation({
        mutationFn: () => {
            const input = {
                license_number: form.license_number.trim() || null,
                specialization: form.specialization.trim() || null,
                consultation_fee: form.consultation_fee,
                is_available: form.is_available,
            };
            return isNew ? doctorsAdminApi.create({ ...input, user_id: Number(form.user_id) }) : doctorsAdminApi.update((doctor as DoctorProfile).id, input);
        },
        onSuccess: () => {
            toast.success(isNew ? "Doctor profile created" : "Doctor profile updated");
            queryClient.invalidateQueries({ queryKey: ["doctors"] });
            onClose();
        },
        onError: (err) => {
            const f = fieldErrors(err);
            setErrors(f);
            if (!Object.keys(f).length) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (isNew && !form.user_id) errs.user_id = "Choose a user account.";
        if (form.consultation_fee === "" || Number(form.consultation_fee) < 0) errs.consultation_fee = "Enter 0 or more.";
        if (Object.keys(errs).length) return setErrors(errs);
        save.mutate();
    };

    const set = (k: keyof typeof form, v: string | boolean) => {
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((e) => ({ ...e, [k]: "" }));
    };

    return (
        <Modal
            open={doctor !== null}
            title={isNew ? "Add Doctor Profile" : `Edit ${(doctor as DoctorProfile | null)?.user.name ?? ""}`}
            onClose={onClose}
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={save.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="doctor-form" className="btn btn-primary" disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save
                    </button>
                </>
            }
        >
            <form id="doctor-form" onSubmit={submit} noValidate>
                {isNew && (
                    <Field label="User account" required error={errors.user_id} htmlFor="df-user" hint="Users with the Doctor role that have no profile yet.">
                        <SearchSelect id="df-user" className={`form-select${invalid(errors.user_id)}`} value={form.user_id} onChange={(e) => set("user_id", e.target.value)}>
                            <option value="">{candidates.isLoading ? "Loading…" : candidates.data?.length ? "Choose a user" : "No users with the Doctor role are waiting for a profile"}</option>
                            {candidates.data?.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} ({u.email})
                                </option>
                            ))}
                        </SearchSelect>
                    </Field>
                )}
                <div className="row">
                    <div className="col-md-6">
                        <Field label="Specialization" error={errors.specialization} htmlFor="df-spec">
                            <input id="df-spec" maxLength={120} className={`form-control${invalid(errors.specialization)}`} value={form.specialization} onChange={(e) => set("specialization", e.target.value)} placeholder="e.g. Paediatrics" />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label="License number" error={errors.license_number} htmlFor="df-lic">
                            <input id="df-lic" placeholder="e.g. MD-12345" maxLength={80} className={`form-control${invalid(errors.license_number)}`} value={form.license_number} onChange={(e) => set("license_number", e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label="Consultation fee" required error={errors.consultation_fee} htmlFor="df-fee">
                            <input id="df-fee" placeholder="e.g. 10.00" type="number" min="0" step="0.01" className={`form-control${invalid(errors.consultation_fee)}`} value={form.consultation_fee} onKeyDown={blockSignKeys} onChange={(e) => set("consultation_fee", clampInput(e.target.value))} />
                        </Field>
                    </div>
                    <div className="col-md-6 d-flex align-items-center">
                        <div className="form-check form-switch mt-md-3">
                            <input id="df-avail" className="form-check-input" type="checkbox" checked={form.is_available} onChange={(e) => set("is_available", e.target.checked)} />
                            <label className="form-check-label" htmlFor="df-avail">
                                Available for assignments and bookings
                            </label>
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

const ScheduleModal = ({ doctor, onClose }: { doctor: DoctorProfile | null; onClose: () => void }) => {
    const queryClient = useQueryClient();
    const [rows, setRows] = useState<DoctorSchedule[]>([]);
    const [error, setError] = useState<string>();

    useEffect(() => {
        if (!doctor) return;
        setError(undefined);
        setRows(doctor.schedules.map((s) => ({ weekday: s.weekday, start_time: hhmm(s.start_time), end_time: hhmm(s.end_time) })));
    }, [doctor]);

    const save = useMutation({
        mutationFn: () => doctorsAdminApi.saveSchedules(doctor!.id, rows),
        onSuccess: () => {
            toast.success(rows.length ? "Working hours saved" : "Working hours cleared");
            queryClient.invalidateQueries({ queryKey: ["doctors"] });
            onClose();
        },
        onError: (err) => setError(Object.values(fieldErrors(err))[0] || errorMessage(err)),
    });

    const setRow = (i: number, patch: Partial<DoctorSchedule>) => {
        setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
        setError(undefined);
    };

    const submit = () => {
        if (rows.some((r) => !r.start_time || !r.end_time || r.end_time <= r.start_time)) return setError("Each row needs an end time after its start time.");
        save.mutate();
    };

    return (
        <Modal
            open={doctor !== null}
            title={`Working Hours — ${doctor?.user.name ?? ""}`}
            onClose={onClose}
            size="lg"
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={save.isPending}>
                        Cancel
                    </button>
                    <button type="button" className="btn btn-primary" onClick={submit} disabled={save.isPending}>
                        {save.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        Save Hours
                    </button>
                </>
            }
        >
            <p className="fs-13 text-muted">
                Appointments can only be booked inside these hours. With no hours set, the doctor can be booked at any time. Walk-in assignments are not limited.
            </p>
            {error && <div className="alert alert-danger py-2">{error}</div>}
            {rows.length === 0 ? (
                <p className="text-muted">No working hours set.</p>
            ) : (
                <div className="d-flex flex-column gap-2 mb-3">
                    {rows.map((r, i) => (
                        <div key={i} className="pc-hours-row">
                            <SearchSelect className="form-select" value={r.weekday} onChange={(e) => setRow(i, { weekday: Number(e.target.value) })} aria-label="Day">
                                {WEEKDAYS.slice(1).map((d, idx) => (
                                    <option key={d} value={idx + 1}>
                                        {d}
                                    </option>
                                ))}
                            </SearchSelect>
                            <TimePicker className="pc-hours-time" placeholder="Start time" invalid={!!r.end_time && r.end_time <= r.start_time} value={r.start_time} onChange={(v) => setRow(i, { start_time: v })} aria-label="Start time" />
                            <span className="text-muted">to</span>
                            <TimePicker className="pc-hours-time" placeholder="End time" invalid={!!r.end_time && r.end_time <= r.start_time} value={r.end_time} onChange={(v) => setRow(i, { end_time: v })} aria-label="End time" />
                            <button type="button" className="btn btn-white text-danger" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} aria-label="Remove row">
                                <i className="icon-trash-2" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
            <div className="d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() =>
                        setRows((rs) => {
                            // Next day without hours yet, with the same times as the last row.
                            const last = rs[rs.length - 1];
                            const used = new Set(rs.map((x) => x.weekday));
                            const start = last ? last.weekday : 0;
                            const next = [1, 2, 3, 4, 5, 6, 7].map((k) => ((start + k - 1) % 7) + 1).find((d) => !used.has(d)) ?? (last ? last.weekday : 1);
                            return [...rs, { weekday: next, start_time: last?.start_time ?? "08:00", end_time: last?.end_time ?? "14:00" }];
                        })
                    }>
                    <i className="icon-plus me-1" />
                    Add Row
                </button>
                <button
                    type="button"
                    className="btn btn-sm btn-white"
                    onClick={() => {
                        setRows([1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start_time: "08:00", end_time: "14:00" })));
                        setError(undefined);
                    }}
                >
                    Mon–Sat 08:00–14:00
                </button>
                {rows.length > 0 && (
                    <button type="button" className="btn btn-sm btn-white text-danger" onClick={() => setRows([])}>
                        Clear all
                    </button>
                )}
            </div>
        </Modal>
    );
};

export default Doctors;

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { appointmentsApi, AppointmentInput } from "../../services/reception";
import { Appointment, PatientSummary } from "../../types/reception";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { formatLongDate, formatTime, localDate } from "../../utils/format";
import Modal from "../ui/Modal";
import DoctorSelect from "./DoctorSelect";
import Field, { invalid } from "./Field";
import PatientPicker from "./PatientPicker";
import TimePicker from "../ui/TimePicker";
import DatePicker from "../ui/DatePicker";

interface AppointmentFormModalProps {
    open: boolean;
    /** Reschedule this appointment; omit to book a new one. */
    appointment?: Appointment | null;
    /** Pre-selected (locked) patient for a new booking. */
    patient?: PatientSummary | null;
    defaultDate?: string;
    onClose: () => void;
}

const DURATIONS = [10, 15, 20, 30, 45, 60, 90];
const WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const timeOf = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const AppointmentFormModal = ({ open, appointment, patient, defaultDate, onClose }: AppointmentFormModalProps) => {
    const queryClient = useQueryClient();
    const editing = !!appointment;

    const [selected, setSelected] = useState<PatientSummary | null>(null);
    const [doctorId, setDoctorId] = useState<number | "">("");
    const [date, setDate] = useState(localDate());
    const [time, setTime] = useState("");
    const [duration, setDuration] = useState(15);
    const [reason, setReason] = useState("");
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!open) return;
        if (appointment) {
            setSelected(appointment.patient ?? null);
            setDoctorId(appointment.doctor_id);
            setDate(localDate(new Date(appointment.scheduled_at)));
            setTime(timeOf(appointment.scheduled_at));
            setDuration(appointment.duration_minutes);
            setReason(appointment.reason ?? "");
            setNotes(appointment.notes ?? "");
        } else {
            setSelected(patient ?? null);
            setDoctorId("");
            setDate(defaultDate && defaultDate >= localDate() ? defaultDate : localDate());
            setTime("");
            setDuration(15);
            setReason("");
            setNotes("");
        }
        setErrors({});
    }, [open, appointment, patient, defaultDate]);

    const { data: day, isFetching: dayLoading } = useQuery({
        queryKey: ["appointments", "doctor-day", doctorId, date, appointment?.id],
        queryFn: () => appointmentsApi.doctorDay(doctorId as number, date, appointment?.id),
        enabled: open && !!doctorId && !!date,
    });

    const weekday = useMemo(() => ((new Date(`${date}T00:00:00`).getDay() + 6) % 7) + 1, [date]);
    const hours = day?.schedules.filter((s) => s.weekday === weekday) ?? [];

    const mutation = useMutation({
        mutationFn: (input: AppointmentInput) => (editing ? appointmentsApi.update(appointment!.id, input) : appointmentsApi.create(input)),
        onSuccess: (a) => {
            toast.success(editing ? "Appointment updated" : `Appointment ${a.appointment_number} booked`);
            queryClient.invalidateQueries({ queryKey: ["appointments"] });
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            onClose();
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            if (!(err as any)?.errors) toast.error(errorMessage(err));
        },
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const errs: Record<string, string> = {};
        if (!selected) errs.patient_id = "Select a patient.";
        if (!doctorId) errs.doctor_id = "Select a doctor.";
        if (!date || !time) errs.scheduled_at = "Choose a date and time.";
        if (Object.keys(errs).length) return setErrors(errs);

        mutation.mutate({
            ...(!editing && { patient_id: selected!.id }),
            doctor_id: doctorId as number,
            scheduled_at: `${date} ${time}`,
            duration_minutes: duration,
            reason: reason.trim() || undefined,
            notes: notes.trim() || undefined,
        });
    };

    return (
        <Modal
            open={open}
            title={editing ? `Reschedule · ${appointment!.appointment_number}` : "Book Appointment"}
            onClose={onClose}
            size="lg"
            footer={
                <>
                    <button type="button" className="btn btn-white" onClick={onClose} disabled={mutation.isPending}>
                        Cancel
                    </button>
                    <button type="submit" form="appointment-form" className="btn btn-primary" disabled={mutation.isPending}>
                        {mutation.isPending && <span className="spinner-border spinner-border-sm me-2" />}
                        {editing ? "Save Changes" : "Book Appointment"}
                    </button>
                </>
            }
        >
            <form id="appointment-form" onSubmit={submit} noValidate>
                <div className="row">
                    <div className="col-lg-7">
                        <Field label="Patient" required error={errors.patient_id}>
                            <PatientPicker value={selected} onChange={(p) => { setSelected(p); setErrors((e) => ({ ...e, patient_id: "" })); }} locked={editing || !!patient} error={errors.patient_id} />
                        </Field>
                        <Field label="Doctor" required error={errors.doctor_id} htmlFor="ap-doctor">
                            <DoctorSelect id="ap-doctor" value={doctorId} onChange={(id) => { setDoctorId(id); setErrors((e) => ({ ...e, doctor_id: "" })); }} error={errors.doctor_id} />
                        </Field>
                        <div className="row">
                            <div className="col-sm-5">
                                <Field label="Date" required htmlFor="ap-date">
                                    <DatePicker id="ap-date" min={localDate()} placeholder="Choose appointment date" invalid={!!errors.scheduled_at} value={date} onChange={(v) => { setDate(v); setErrors((er) => ({ ...er, scheduled_at: "" })); }} />
                                </Field>
                            </div>
                            <div className="col-sm-4 col-7">
                                <Field label="Time" required htmlFor="ap-time">
                                    <TimePicker id="ap-time" placeholder="Choose time" invalid={!!errors.scheduled_at} value={time} onChange={(v) => { setTime(v); setErrors((er) => ({ ...er, scheduled_at: "" })); }} />
                                </Field>
                            </div>
                            <div className="col-sm-3 col-5">
                                <Field label="Minutes" required htmlFor="ap-duration">
                                    <select id="ap-duration" className={`form-select${invalid(errors.duration_minutes)}`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                                        {DURATIONS.map((d) => (
                                            <option key={d} value={d}>
                                                {d}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                        </div>
                        {(errors.scheduled_at || errors.duration_minutes) && (
                            <div className="alert alert-danger py-2 fs-13">{errors.scheduled_at || errors.duration_minutes}</div>
                        )}
                        <Field label="Reason" error={errors.reason} htmlFor="ap-reason">
                            <input id="ap-reason" maxLength={255} className={`form-control${invalid(errors.reason)}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Follow-up, check-up" />
                        </Field>
                        <Field label="Notes" error={errors.notes} className="mb-lg-0" htmlFor="ap-notes">
                            <textarea id="ap-notes" placeholder="Anything the doctor or reception should know (optional)" rows={2} maxLength={1000} className={`form-control${invalid(errors.notes)}`} value={notes} onChange={(e) => setNotes(e.target.value)} />
                        </Field>
                    </div>

                    <div className="col-lg-5">
                        <div className="border rounded p-3 h-100 bg-light">
                            <h6 className="mb-1">Doctor's day</h6>
                            <p className="fs-12 text-muted mb-3">{date ? formatLongDate(date) : "Pick a date"}</p>
                            {!doctorId ? (
                                <p className="fs-13 text-muted mb-0">Select a doctor to see booked times.</p>
                            ) : dayLoading && !day ? (
                                <p className="fs-13 text-muted mb-0">
                                    <span className="spinner-border spinner-border-sm me-2" />
                                    Loading...
                                </p>
                            ) : (
                                <>
                                    <p className="fs-13 mb-2">
                                        <i className="icon-clock me-1" />
                                        {day?.schedules.length
                                            ? hours.length
                                                ? `Works ${hours.map((h) => `${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`).join(", ")}`
                                                : `Not working on ${WEEKDAYS[weekday]}`
                                            : "No working hours set (any time can be booked)"}
                                    </p>
                                    {day?.appointments.length ? (
                                        <ul className="list-unstyled mb-0">
                                            {day.appointments.map((a) => (
                                                <li key={a.id} className="d-flex justify-content-between border-bottom py-1 fs-13">
                                                    <span className="fw-medium text-dark">
                                                        {formatTime(a.scheduled_at)}–{formatTime(a.ends_at)}
                                                    </span>
                                                    <span className="text-muted text-truncate ms-2">{a.patient?.full_name}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="fs-13 text-success mb-0">
                                            <i className="icon-circle-check me-1" />
                                            No bookings yet — the whole day is free.
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default AppointmentFormModal;

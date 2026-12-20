import axiosInstance from "../utils/axios";
import { IApiResponse } from "../types";
import {
    Appointment,
    DoctorDay,
    DoctorOption,
    Patient,
    PatientDetail,
    PatientInput,
    PatientSummary,
    QueueData,
    Visit,
    VisitDetail,
    VitalSigns,
} from "../types/reception";

type Params = Record<string, string | number | undefined>;

/** Drops empty filters so they are not sent as `?status=`. */
const clean = (params: Params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null));

const data = <T,>(res: { data: { data: T } }) => res.data.data;

export const patientsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Patient>>("/patients", { params: clean(params) })).data,
    lookup: async (q: string) => data<PatientSummary[]>(await axiosInstance.get("/patients/lookup", { params: { q } })),
    get: async (id: number) => data<PatientDetail>(await axiosInstance.get(`/patients/${id}`)),
    create: async (input: PatientInput) => data<Patient>(await axiosInstance.post("/patients", input)),
    update: async (id: number, input: PatientInput) => data<Patient>(await axiosInstance.patch(`/patients/${id}`, input)),
    remove: async (id: number) => axiosInstance.delete(`/patients/${id}`),
};

export const doctorsApi = {
    options: async () => data<DoctorOption[]>(await axiosInstance.get("/doctors/options")),
};

export interface CheckInInput {
    patient_id: number;
    visit_type: "walk_in" | "follow_up" | "emergency";
    chief_complaint?: string;
    notes?: string;
    doctor_id?: number | null;
}

export type VitalsInput = Partial<Record<Exclude<keyof VitalSigns, "id" | "measured_at" | "recorded_by" | "notes">, number | string>> & { notes?: string };

export const visitsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Visit>>("/visits", { params: clean(params) })).data,
    queue: async (params: Params = {}) => data<QueueData>(await axiosInstance.get("/visits/queue", { params: clean(params) })),
    get: async (id: number) => data<VisitDetail>(await axiosInstance.get(`/visits/${id}`)),
    checkIn: async (input: CheckInInput) => data<VisitDetail>(await axiosInstance.post("/visits", input)),
    assign: async (id: number, doctor_id: number, notes?: string) => data<VisitDetail>(await axiosInstance.post(`/visits/${id}/assign`, { doctor_id, notes })),
    vitals: async (id: number, input: VitalsInput) => data<VitalSigns>(await axiosInstance.post(`/visits/${id}/vitals`, input)),
    cancel: async (id: number, reason: string) => data<VisitDetail>(await axiosInstance.post(`/visits/${id}/cancel`, { reason })),
};

export interface AppointmentInput {
    patient_id?: number;
    doctor_id: number;
    /** Local wall-clock time, "YYYY-MM-DD HH:mm". */
    scheduled_at: string;
    duration_minutes: number;
    reason?: string;
    notes?: string;
}

export const appointmentsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Appointment>>("/appointments", { params: clean(params) })).data,
    doctorDay: async (doctor_id: number, date: string, ignore_id?: number) =>
        data<DoctorDay>(await axiosInstance.get("/appointments/doctor-day", { params: clean({ doctor_id, date, ignore_id }) })),
    create: async (input: AppointmentInput) => data<Appointment>(await axiosInstance.post("/appointments", input)),
    update: async (id: number, input: AppointmentInput) => data<Appointment>(await axiosInstance.patch(`/appointments/${id}`, input)),
    confirm: async (id: number) => data<Appointment>(await axiosInstance.post(`/appointments/${id}/confirm`)),
    cancel: async (id: number, reason: string) => data<Appointment>(await axiosInstance.post(`/appointments/${id}/cancel`, { reason })),
    noShow: async (id: number) => data<Appointment>(await axiosInstance.post(`/appointments/${id}/no-show`)),
    checkIn: async (id: number, chief_complaint?: string) =>
        data<{ visit_id: number; visit_number: string }>(await axiosInstance.post(`/appointments/${id}/check-in`, { chief_complaint })),
};

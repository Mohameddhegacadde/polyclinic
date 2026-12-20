export type Sex = "male" | "female" | "other" | "unknown";
export type VisitStatus = "waiting" | "assigned" | "in_consultation" | "awaiting_pharmacy" | "completed" | "cancelled";
export type VisitType = "walk_in" | "appointment" | "follow_up" | "emergency";
export type AppointmentStatus = "booked" | "confirmed" | "arrived" | "cancelled" | "no_show";

export interface UserRef {
    id: number;
    name: string;
}

export interface PatientSummary {
    id: number;
    patient_number: string;
    full_name: string;
    sex: Sex;
    date_of_birth: string | null;
    age: number | null;
    phone: string | null;
    is_active?: boolean;
}

export interface Patient extends PatientSummary {
    email: string | null;
    address: string | null;
    blood_group: string | null;
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    notes: string | null;
    registered_at: string;
    is_active: boolean;
    created_by?: UserRef | null;
}

export interface PatientDetail extends Patient {
    visits_count: number;
    open_visit: Visit | null;
    recent_visits: Visit[];
    upcoming_appointments: Appointment[];
}

export type PatientInput = Pick<
    Patient,
    | "full_name"
    | "sex"
    | "date_of_birth"
    | "phone"
    | "email"
    | "address"
    | "blood_group"
    | "emergency_contact_name"
    | "emergency_contact_phone"
    | "notes"
> & { is_active?: boolean; confirm_duplicate?: boolean };

export interface DoctorOption {
    id: number;
    name: string;
    specialization: string | null;
    consultation_fee: string;
}

export interface DoctorRef {
    id: number;
    user_id: number;
    specialization?: string | null;
    user: UserRef;
}

export interface Assignment {
    id: number;
    visit_id: number;
    doctor_id: number;
    status: "assigned" | "in_progress" | "completed" | "transferred" | "cancelled";
    assigned_at: string;
    notes: string | null;
    doctor: DoctorRef;
    assigned_by?: UserRef;
}

export interface VitalSigns {
    id: number;
    measured_at: string;
    temperature_c: number | null;
    systolic_bp: number | null;
    diastolic_bp: number | null;
    pulse_bpm: number | null;
    respiratory_rate: number | null;
    oxygen_saturation: number | null;
    weight_kg: number | null;
    height_cm: number | null;
    notes: string | null;
    recorded_by?: UserRef;
}

export interface Visit {
    id: number;
    patient_id: number;
    appointment_id: number | null;
    visit_number: string;
    visit_type: VisitType;
    visit_at: string;
    chief_complaint: string | null;
    status: VisitStatus;
    notes: string | null;
    patient?: PatientSummary;
    current_assignment?: Assignment | null;
    latest_vitals?: VitalSigns | null;
}

export interface VisitDetail extends Visit {
    patient: Patient;
    appointment: Pick<Appointment, "id" | "appointment_number" | "scheduled_at" | "ends_at" | "status"> | null;
    assignments: Assignment[];
    vital_signs: VitalSigns[];
    created_by: UserRef | null;
    cancelled_by: UserRef | null;
    cancelled_at: string | null;
    cancellation_reason: string | null;
}

export interface QueueData {
    visits: Visit[];
    counts: { waiting: number; assigned: number; in_consultation: number };
}

export interface Appointment {
    id: number;
    appointment_number: string;
    patient_id: number;
    doctor_id: number;
    scheduled_at: string;
    ends_at: string;
    duration_minutes: number;
    status: AppointmentStatus;
    reason: string | null;
    notes: string | null;
    cancellation_reason?: string | null;
    patient?: PatientSummary;
    doctor?: DoctorRef;
    visit?: { id: number; visit_number: string; status: VisitStatus } | null;
}

export interface DoctorDay {
    appointments: (Pick<Appointment, "id" | "appointment_number" | "scheduled_at" | "ends_at" | "status"> & {
        patient: Pick<PatientSummary, "id" | "full_name">;
    })[];
    schedules: { weekday: number; start_time: string; end_time: string; effective_from: string | null; effective_to: string | null }[];
}

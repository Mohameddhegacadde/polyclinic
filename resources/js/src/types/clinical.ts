import { PatientSummary, Patient, UserRef, VitalSigns, Visit } from "./reception";

export type ConsultationStatus = "draft" | "signed";
export type PrescriptionStatus = "draft" | "pending" | "processing" | "partially_dispensed" | "dispensed" | "cancelled";
export type AllergyType = "drug" | "food" | "environmental" | "other";
export type AllergySeverity = "mild" | "moderate" | "severe" | "life_threatening";
export type ConditionType = "chronic" | "past_illness" | "surgery" | "family_history";

export interface Diagnosis {
    id: number;
    diagnosis_code: string | null;
    diagnosis_name: string;
    pivot?: { is_primary: boolean | number; notes: string | null };
}

export interface MedicineOption {
    id: number;
    medicine_code: string;
    generic_name: string;
    brand_name: string | null;
    strength: string | null;
    dosage_form: string | null;
    available_stock: string | number | null;
    default_sale_price?: string;
    is_prescription_required?: boolean;
    unit: { id: number; unit_name: string; abbreviation: string } | null;
}

export interface PrescriptionItem {
    id: number;
    prescription_id: number;
    medicine_id: number;
    dose: string | null;
    route: string | null;
    frequency: string | null;
    duration: string | null;
    quantity_prescribed: string;
    instructions: string | null;
    medicine: MedicineOption;
}

export interface Prescription {
    id: number;
    consultation_id: number;
    prescription_number: string;
    prescribed_at: string;
    submitted_at: string | null;
    status: PrescriptionStatus;
    instructions: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    cancelled_by?: UserRef | null;
    items?: PrescriptionItem[];
    items_count?: number;
    /** Detail only: the signed-in user prescribed it. */
    is_own?: boolean;
    consultation?: {
        id: number;
        visit_id: number;
        doctor_id: number;
        doctor: { id: number; user: UserRef };
        visit: { id: number; patient_id: number; visit_number: string; patient: PatientSummary };
    };
}

export interface Allergy {
    id: number;
    patient_id: number;
    allergy_type: AllergyType;
    allergen: string;
    medicine_id: number | null;
    reaction: string | null;
    severity: AllergySeverity;
    noted_on: string | null;
    is_active: boolean;
    recorded_by?: UserRef;
}

export interface Condition {
    id: number;
    patient_id: number;
    condition_type: ConditionType;
    condition_name: string;
    diagnosis_id: number | null;
    onset_date: string | null;
    status: "active" | "resolved";
    notes: string | null;
    recorded_by?: UserRef;
}

export interface MedicalHistory {
    allergies: Allergy[];
    conditions: Condition[];
}

export interface ConsultationSummary {
    id: number;
    visit_id: number;
    doctor_id: number;
    consultation_at: string;
    status: ConsultationStatus;
    assessment: string | null;
    signed_at: string | null;
    follow_up_date: string | null;
    prescription_items_count?: number;
    diagnoses: Diagnosis[];
    doctor: { id: number; user: UserRef };
    visit?: { id: number; patient_id: number; visit_number: string; visit_type: string; chief_complaint: string | null; patient: PatientSummary };
}

export interface ConsultationDetail extends ConsultationSummary {
    history_of_present_illness: string | null;
    examination_notes: string | null;
    treatment_plan: string | null;
    can_edit: boolean;
    /** The signed-in user is the consultation's doctor. */
    is_own: boolean;
    prescriptions: Prescription[];
    visit: Visit & {
        patient: Patient & { allergies: Allergy[]; conditions: Condition[] };
        latest_vitals: VitalSigns | null;
    };
    previous_consultations: (Pick<ConsultationSummary, "id" | "doctor_id" | "consultation_at" | "assessment" | "diagnoses"> & { doctor: { id: number; user: UserRef } })[];
}

export interface MyQueueVisit extends Visit {
    active_allergies_count: number;
    consultation: { id: number; visit_id: number; status: ConsultationStatus } | null;
}

export interface MyQueue {
    doctor: { id: number; name: string };
    visits: MyQueueVisit[];
    completed_today: number;
}

export interface DoctorSchedule {
    id?: number;
    weekday: number;
    start_time: string;
    end_time: string;
}

export interface DoctorProfile {
    id: number;
    user_id: number;
    license_number: string | null;
    specialization: string | null;
    consultation_fee: string;
    is_available: boolean;
    waiting_count: number;
    consultations_today: number;
    user: { id: number; name: string; email: string; phone: string | null; status: string };
    schedules: DoctorSchedule[];
}

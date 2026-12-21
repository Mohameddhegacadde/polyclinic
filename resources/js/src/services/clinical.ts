import axiosInstance from "../utils/axios";
import { IApiResponse } from "../types";
import {
    Allergy,
    Condition,
    ConsultationDetail,
    ConsultationSummary,
    Diagnosis,
    DoctorProfile,
    DoctorSchedule,
    MedicalHistory,
    MedicineOption,
    MyQueue,
    Prescription,
} from "../types/clinical";

type Params = Record<string, string | number | boolean | undefined>;
const clean = (params: Params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null && v !== false));
const data = <T,>(res: { data: { data: T } }) => res.data.data;

export interface ItemInput {
    medicine_id?: number;
    dose: string;
    route: string;
    frequency: string;
    duration: string;
    quantity_prescribed: number | string;
    instructions?: string;
    acknowledge_allergy?: boolean;
}

export type NotesInput = Partial<Pick<ConsultationDetail, "history_of_present_illness" | "examination_notes" | "assessment" | "treatment_plan" | "follow_up_date">>;

export const consultationsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<ConsultationSummary>>("/consultations", { params: clean(params) })).data,
    myQueue: async () => data<MyQueue>(await axiosInstance.get("/consultations/my-queue")),
    start: async (visitId: number) => data<{ id: number }>(await axiosInstance.post(`/consultations/start/${visitId}`)),
    get: async (id: number) => data<ConsultationDetail>(await axiosInstance.get(`/consultations/${id}`)),
    saveNotes: async (id: number, input: NotesInput) => data<ConsultationDetail>(await axiosInstance.patch(`/consultations/${id}`, input)),
    addDiagnosis: async (id: number, diagnosis_id: number, is_primary = false) =>
        data<ConsultationDetail>(await axiosInstance.post(`/consultations/${id}/diagnoses`, { diagnosis_id, is_primary })),
    setPrimary: async (id: number, diagnosisId: number) => data<ConsultationDetail>(await axiosInstance.post(`/consultations/${id}/diagnoses/${diagnosisId}/primary`)),
    removeDiagnosis: async (id: number, diagnosisId: number) => data<ConsultationDetail>(await axiosInstance.delete(`/consultations/${id}/diagnoses/${diagnosisId}`)),
    addItem: async (id: number, input: ItemInput) => data<ConsultationDetail>(await axiosInstance.post(`/consultations/${id}/items`, input)),
    updateItem: async (id: number, itemId: number, input: ItemInput) => data<ConsultationDetail>(await axiosInstance.patch(`/consultations/${id}/items/${itemId}`, input)),
    removeItem: async (id: number, itemId: number) => data<ConsultationDetail>(await axiosInstance.delete(`/consultations/${id}/items/${itemId}`)),
    complete: async (id: number) => {
        const res = await axiosInstance.post(`/consultations/${id}/complete`);
        return { consultation: res.data.data as ConsultationDetail, message: res.data.message as string };
    },
};

export const prescriptionsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Prescription>>("/prescriptions", { params: clean(params) })).data,
    get: async (id: number) => data<Prescription>(await axiosInstance.get(`/prescriptions/${id}`)),
    cancel: async (id: number, reason: string) => data<Prescription>(await axiosInstance.post(`/prescriptions/${id}/cancel`, { reason })),
};

export const diagnosesApi = {
    lookup: async (q: string) => data<Diagnosis[]>(await axiosInstance.get("/diagnoses/lookup", { params: { q } })),
    /** Whole list, for dropdowns. */
    all: async () => data<Diagnosis[]>(await axiosInstance.get("/diagnoses/lookup")),
    create: async (input: { diagnosis_code?: string; diagnosis_name: string }) => data<Diagnosis>(await axiosInstance.post("/diagnoses", input)),
};

export const medicinesApi = {
    lookup: async (q: string) => data<MedicineOption[]>(await axiosInstance.get("/medicines/lookup", { params: { q } })),
    /** Every active medicine with stock, for dropdowns. */
    all: async () => data<MedicineOption[]>(await axiosInstance.get("/medicines/lookup")),
};

export type AllergyInput = Pick<Allergy, "allergy_type" | "allergen" | "severity"> & Partial<Pick<Allergy, "reaction" | "noted_on" | "medicine_id" | "is_active">>;
export type ConditionInput = Pick<Condition, "condition_type" | "condition_name" | "status"> & Partial<Pick<Condition, "onset_date" | "notes" | "diagnosis_id">>;

export const historyApi = {
    get: async (patientId: number) => data<MedicalHistory>(await axiosInstance.get(`/patients/${patientId}/history`)),
    addAllergy: async (patientId: number, input: AllergyInput) => data<Allergy>(await axiosInstance.post(`/patients/${patientId}/history/allergies`, input)),
    updateAllergy: async (patientId: number, id: number, input: AllergyInput) => data<Allergy>(await axiosInstance.patch(`/patients/${patientId}/history/allergies/${id}`, input)),
    addCondition: async (patientId: number, input: ConditionInput) => data<Condition>(await axiosInstance.post(`/patients/${patientId}/history/conditions`, input)),
    updateCondition: async (patientId: number, id: number, input: ConditionInput) =>
        data<Condition>(await axiosInstance.patch(`/patients/${patientId}/history/conditions/${id}`, input)),
};

export const doctorsAdminApi = {
    list: async () => data<DoctorProfile[]>(await axiosInstance.get("/doctors")),
    candidates: async () => data<{ id: number; name: string; email: string }[]>(await axiosInstance.get("/doctors/candidates")),
    create: async (input: Partial<DoctorProfile> & { user_id: number }) => data<DoctorProfile>(await axiosInstance.post("/doctors", input)),
    update: async (id: number, input: Partial<DoctorProfile>) => data<DoctorProfile>(await axiosInstance.patch(`/doctors/${id}`, input)),
    saveSchedules: async (id: number, schedules: DoctorSchedule[]) => data<DoctorSchedule[]>(await axiosInstance.put(`/doctors/${id}/schedules`, { schedules })),
};

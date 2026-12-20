import { fetcher } from "../utils/axios";

export interface ReceptionStats {
    total_patients: number;
    patients_today: number;
    visits_today: number;
    waiting: number;
    with_doctor: number;
    completed_today: number;
    appointments_today: number;
    appointments_pending_today: number;
}

export interface DoctorStats {
    assigned_today: number;
    waiting: number;
    in_consultation: number;
    completed_today: number;
    pending_prescriptions: number;
}

export interface PharmacyStats {
    total_medicines: number;
    in_stock: number;
    low_stock: number;
    out_of_stock: number;
    expiring_soon: number;
    prescriptions_today: number;
    pending_prescriptions: number;
    dispensed_today: number;
    sales_today: number;
}

export interface FinanceStats {
    payments_today: number;
    payments_count_today: number;
}

export interface DashboardCharts {
    visits_by_day?: { date: string; total: number }[];
    visits_by_type?: { type: string; total: number }[];
    appointments_next_7_days?: { date: string; total: number }[];
}

/** Sections are present only when the user has the matching permissions. */
export interface DashboardData {
    reception?: ReceptionStats;
    doctor?: DoctorStats;
    pharmacy?: PharmacyStats;
    finance?: FinanceStats;
    charts?: DashboardCharts;
}

export const dashboardService = {
    get: async (): Promise<DashboardData> => {
        const res = await fetcher<{ data: DashboardData }>("/dashboard");
        return res.data;
    },
};

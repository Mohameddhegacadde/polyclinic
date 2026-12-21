import { IApiResponse } from "../types";
import { BillableVisit, DraftLine, Expense, ExpenseCategory, FinanceSummary, Invoice, Payment } from "../types/finance";
import axiosInstance from "../utils/axios";

type Params = Record<string, string | number | boolean | undefined>;
const clean = (params: Params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null && v !== false));
const data = <T,>(res: { data: { data: T } }) => res.data.data;

export interface InvoiceInput {
    patient_id?: number | null;
    visit_id?: number | null;
    invoice_type: string;
    discount_amount?: number | string;
    tax_amount?: number | string;
    notes?: string;
    items: DraftLine[];
}

export interface PayInput {
    amount: number | string;
    payment_method: string;
    transaction_reference?: string;
    notes?: string;
}

export interface ExpenseInput {
    category_id: number | "";
    expense_date: string;
    description: string;
    amount: number | string;
    payment_method: string;
}

export const invoicesApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Invoice>>("/invoices", { params: clean(params) })).data,
    get: async (id: number) => data<Invoice>(await axiosInstance.get(`/invoices/${id}`)),
    billableVisits: async (q: string) => data<BillableVisit[]>(await axiosInstance.get("/invoices/billable-visits", { params: clean({ q }) })),
    visitDraft: async (visitId: number) => data<{ lines: DraftLine[]; dispensing_ids: number[]; visit: BillableVisit }>(await axiosInstance.get(`/invoices/visit-draft/${visitId}`)),
    create: async (input: InvoiceInput) => data<Invoice>(await axiosInstance.post("/invoices", input)),
    pay: async (id: number, input: PayInput) => data<Payment>(await axiosInstance.post(`/invoices/${id}/payments`, input)),
    void: async (id: number, reason: string) => data<Invoice>(await axiosInstance.post(`/invoices/${id}/void`, { reason })),
};

export const paymentsApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Payment> & { total_collected: number }>("/payments", { params: clean(params) })).data,
    reverse: async (id: number, reason: string) => data<Payment>(await axiosInstance.post(`/payments/${id}/reverse`, { reason })),
};

export const expensesApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Expense> & { total_posted: number }>("/expenses", { params: clean(params) })).data,
    create: async (input: ExpenseInput) => data<Expense>(await axiosInstance.post("/expenses", input)),
    update: async (id: number, input: ExpenseInput) => data<Expense>(await axiosInstance.patch(`/expenses/${id}`, input)),
    void: async (id: number, reason: string) => data<Expense>(await axiosInstance.post(`/expenses/${id}/void`, { reason })),
    categories: async () => data<ExpenseCategory[]>(await axiosInstance.get("/expenses/categories")),
    addCategory: async (category_name: string, description?: string) => data<ExpenseCategory>(await axiosInstance.post("/expenses/categories", { category_name, description: description || undefined })),
    updateCategory: async (id: number, category_name: string, description?: string) => data<ExpenseCategory>(await axiosInstance.patch(`/expenses/categories/${id}`, { category_name, description: description || undefined })),
    removeCategory: async (id: number) => axiosInstance.delete(`/expenses/categories/${id}`),
};

export const reportsApi = {
    summary: async (date_from: string, date_to: string) => data<FinanceSummary>(await axiosInstance.get("/finance/summary", { params: { date_from, date_to } })),
};

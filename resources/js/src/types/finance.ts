export type InvoiceStatus = "issued" | "partially_paid" | "paid" | "void";
export type PayMethod = "cash" | "card" | "mobile_money" | "bank_transfer" | "insurance" | "other";

export const METHOD_LABEL: Record<string, string> = { cash: "Cash", card: "Card", mobile_money: "Mobile money", bank_transfer: "Bank transfer", insurance: "Insurance", other: "Other" };
export const TYPE_LABEL: Record<string, string> = { visit: "Visit", prescription: "Prescription", pharmacy_sale: "Pharmacy sale", other: "Other" };

export interface Invoice {
    id: number;
    invoice_number: string;
    invoice_type: string;
    status: InvoiceStatus;
    issued_at: string;
    due_date: string | null;
    subtotal: string;
    discount_amount: string;
    tax_amount: string;
    total_amount: string;
    paid_amount: number | string;
    balance: number;
    notes: string | null;
    void_reason: string | null;
    patient?: { id: number; patient_number: string; full_name: string; phone?: string | null } | null;
    creator?: { id: number; name: string };
    items?: { id: number; item_type: string; description: string; quantity: string; unit_price: string; line_total: string }[];
    allocations?: { payment_id: number; allocated_amount: string; payment: Payment }[];
}

export interface Payment {
    id: number;
    receipt_number: string;
    payment_date: string;
    amount: string;
    payment_method: string;
    transaction_reference: string | null;
    status: "completed" | "reversed";
    notes: string | null;
    receiver?: { id: number; name: string };
    allocations?: { invoice: { id: number; invoice_number: string; patient?: { full_name: string; patient_number: string } | null } }[];
}

export interface ExpenseCategory {
    id: number;
    category_name: string;
    description: string | null;
    expenses_count?: number;
}

export interface Expense {
    id: number;
    expense_number: string;
    expense_date: string;
    description: string;
    amount: string;
    payment_method: string;
    status: "posted" | "void";
    category?: { id: number; category_name: string };
    recorder?: { id: number; name: string };
}

export interface FinanceSummary {
    range: [string, string];
    invoiced: number;
    invoice_count: number;
    collected: number;
    payment_count: number;
    expenses: number;
    net: number;
    outstanding: number;
    by_method: { m: string; v: string; c: number }[];
    by_category: { n: string; v: string; c: number }[];
    by_type: { t: string; v: string; c: number }[];
    daily: { date: string; collected: number; expenses: number }[];
    unpaid: { id: number; invoice_number: string; patient: string; issued_at: string; balance: number }[];
}

export interface BillableVisit {
    id: number;
    visit_number: string;
    visit_at: string;
    patient: { id: number; patient_number: string; full_name: string };
}

export interface DraftLine {
    item_type: string;
    description: string;
    medicine_id?: number | null;
    dispensing_id?: number | null;
    quantity: number | string;
    unit_price: number | string;
}

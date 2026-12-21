import { IApiResponse } from "../types";
import { Batch, Category, Purchase, Sale, Supplier, DispenseDetail, InventorySummary, Medicine, QueueRx, StockMovement, Unit } from "../types/pharmacy";
import axiosInstance from "../utils/axios";

type Params = Record<string, string | number | boolean | undefined>;
const clean = (params: Params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined && v !== null && v !== false));
const data = <T,>(res: { data: { data: T } }) => res.data.data;

export interface MedicineInput {
    generic_name: string;
    brand_name?: string;
    strength?: string;
    dosage_form?: string;
    medicine_code: string;
    barcode?: string;
    category_id?: number | null;
    unit_id: number;
    reorder_level: number | string;
    default_sale_price: number | string;
    is_prescription_required: boolean;
    is_active: boolean;
}

export interface ReceiveInput {
    medicine_id: number;
    batch_number: string;
    manufacture_date?: string;
    expiry_date: string;
    quantity: number | string;
    unit_cost: number | string;
    notes?: string;
}

export const pharmacyApi = {
    queue: async (params: Params) => (await axiosInstance.get<IApiResponse<QueueRx>>("/pharmacy/queue", { params: clean(params) })).data,
    get: async (id: number) => data<DispenseDetail>(await axiosInstance.get(`/pharmacy/prescriptions/${id}`)),
    dispense: async (id: number, lines: { item_id: number; quantity: number }[], notes?: string) => {
        const res = await axiosInstance.post(`/pharmacy/prescriptions/${id}/dispense`, { lines, notes: notes || undefined });
        return { message: res.data.message as string, status: res.data.data.prescription_status as string };
    },
};

export const medicinesAdminApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Medicine>>("/medicines", { params: clean(params) })).data,
    create: async (input: MedicineInput) => data<Medicine>(await axiosInstance.post("/medicines", input)),
    update: async (id: number, input: MedicineInput) => data<Medicine>(await axiosInstance.patch(`/medicines/${id}`, input)),
    remove: async (id: number) => axiosInstance.delete(`/medicines/${id}`),
    updateCategory: async (id: number, category_name: string) => data<Category>(await axiosInstance.patch(`/medicines/categories/${id}`, { category_name })),
    removeCategory: async (id: number) => axiosInstance.delete(`/medicines/categories/${id}`),
    updateUnit: async (id: number, unit_name: string, abbreviation: string) => data<Unit>(await axiosInstance.patch(`/medicines/units/${id}`, { unit_name, abbreviation })),
    removeUnit: async (id: number) => axiosInstance.delete(`/medicines/units/${id}`),
    categories: async () => data<Category[]>(await axiosInstance.get("/medicines/categories")),
    addCategory: async (category_name: string) => data<Category>(await axiosInstance.post("/medicines/categories", { category_name })),
    units: async () => data<Unit[]>(await axiosInstance.get("/medicines/units")),
    addUnit: async (unit_name: string, abbreviation: string) => data<Unit>(await axiosInstance.post("/medicines/units", { unit_name, abbreviation })),
};

export const inventoryApi = {
    summary: async () => data<InventorySummary>(await axiosInstance.get("/inventory/summary")),
    batches: async (params: Params) => (await axiosInstance.get<IApiResponse<Batch>>("/inventory/batches", { params: clean(params) })).data,
    movements: async (params: Params) => (await axiosInstance.get<IApiResponse<StockMovement>>("/inventory/movements", { params: clean(params) })).data,
    receive: async (input: ReceiveInput) => data<Batch>(await axiosInstance.post("/inventory/receive", input)),
    adjust: async (id: number, input: { quantity: number; type: string; reason: string }) => data<Batch>(await axiosInstance.post(`/inventory/batches/${id}/adjust`, input)),
};

export type SupplierInput = Pick<Supplier, "supplier_name" | "is_active"> & Partial<Pick<Supplier, "contact_person" | "phone" | "email" | "address">>;

export const suppliersApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Supplier>>("/suppliers", { params: clean(params) })).data,
    options: async () => data<Pick<Supplier, "id" | "supplier_name">[]>(await axiosInstance.get("/suppliers/options")),
    create: async (input: SupplierInput) => data<Supplier>(await axiosInstance.post("/suppliers", input)),
    update: async (id: number, input: SupplierInput) => data<Supplier>(await axiosInstance.patch(`/suppliers/${id}`, input)),
    remove: async (id: number) => axiosInstance.delete(`/suppliers/${id}`),
};

export interface PurchaseInput {
    supplier_id: number;
    supplier_invoice_number?: string;
    purchase_date: string;
    discount_amount?: number | string;
    tax_amount?: number | string;
    notes?: string;
    items: { medicine_id: number; batch_number: string; manufacture_date?: string; expiry_date: string; quantity: number | string; unit_cost: number | string }[];
}

export const purchasesApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Purchase>>("/purchases", { params: clean(params) })).data,
    get: async (id: number) => data<Purchase>(await axiosInstance.get(`/purchases/${id}`)),
    create: async (input: PurchaseInput) => data<Purchase>(await axiosInstance.post("/purchases", input)),
    update: async (id: number, input: PurchaseInput) => data<Purchase>(await axiosInstance.patch(`/purchases/${id}`, input)),
    receive: async (id: number) => data<Purchase>(await axiosInstance.post(`/purchases/${id}/receive`)),
    cancel: async (id: number, reason: string) => data<Purchase>(await axiosInstance.post(`/purchases/${id}/cancel`, { reason })),
};

export interface SaleInput {
    customer_name?: string;
    customer_phone?: string;
    discount_amount?: number | string;
    notes?: string;
    payment_method?: string;
    items: { medicine_id: number; quantity: number | string }[];
}

export const salesApi = {
    list: async (params: Params) => (await axiosInstance.get<IApiResponse<Sale>>("/pharmacy-sales", { params: clean(params) })).data,
    get: async (id: number) => data<Sale>(await axiosInstance.get(`/pharmacy-sales/${id}`)),
    create: async (input: SaleInput) => data<Sale>(await axiosInstance.post("/pharmacy-sales", input)),
    cancel: async (id: number, reason: string) => data<Sale>(await axiosInstance.post(`/pharmacy-sales/${id}/cancel`, { reason })),
};

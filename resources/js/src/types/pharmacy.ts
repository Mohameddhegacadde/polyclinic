import { PrescriptionStatus } from "./clinical";
import { PatientSummary, UserRef } from "./reception";

export interface Unit {
    id: number;
    unit_name: string;
    abbreviation: string;
}
export interface Category {
    id: number;
    category_name: string;
}

export interface Medicine {
    id: number;
    medicine_code: string;
    barcode: string | null;
    generic_name: string;
    brand_name: string | null;
    strength: string | null;
    dosage_form: string | null;
    category_id: number | null;
    unit_id: number;
    reorder_level: string;
    default_sale_price: string;
    is_prescription_required: boolean;
    is_active: boolean;
    available_stock: string | number | null;
    category?: Category | null;
    unit?: Unit;
}

export interface Batch {
    id: number;
    medicine_id: number;
    batch_number: string;
    manufacture_date: string | null;
    expiry_date: string | null;
    quantity_received: string;
    quantity_on_hand: string;
    unit_cost: string;
    medicine?: Pick<Medicine, "id" | "medicine_code" | "generic_name" | "brand_name" | "strength"> & { unit?: { abbreviation: string } };
}

export interface QueueRx {
    id: number;
    prescription_number: string;
    status: PrescriptionStatus;
    submitted_at: string | null;
    prescribed_at: string;
    items_count: number;
    has_allergies: boolean;
    consultation: {
        doctor: { user: UserRef };
        visit: { id: number; visit_number: string; patient: PatientSummary };
    };
}

export interface DispenseItem {
    id: number;
    medicine_id: number;
    dose: string | null;
    route: string | null;
    frequency: string | null;
    duration: string | null;
    instructions: string | null;
    quantity_prescribed: string;
    quantity_dispensed: number;
    quantity_remaining: number;
    medicine: Medicine;
    batches: { id: number; batch_number: string; expiry_date: string | null; quantity_on_hand: string }[];
}

export interface DispensingRecord {
    id: number;
    dispensing_number: string;
    dispensed_at: string;
    status: string;
    notes: string | null;
    dispenser?: UserRef;
    items: { id: number; prescription_item_id: number; quantity_dispensed: string; batch?: { batch_number: string; expiry_date: string | null } }[];
}

export interface DispenseDetail {
    id: number;
    prescription_number: string;
    status: PrescriptionStatus;
    submitted_at: string | null;
    prescribed_at: string;
    instructions: string | null;
    consultation: {
        id: number;
        visit_id: number;
        doctor: { user: UserRef };
        visit: { id: number; visit_number: string; patient_id: number; patient: PatientSummary };
    };
    items: DispenseItem[];
    dispensings: DispensingRecord[];
    allergies: { id: number; allergen: string; severity: string; reaction: string | null; allergy_type: string; medicine_id: number | null }[];
}

export interface StockMovement {
    id: number;
    movement_type: string;
    quantity_in: string;
    quantity_out: string;
    movement_at: string;
    notes: string | null;
    medicine?: Pick<Medicine, "generic_name" | "brand_name" | "strength"> & { unit?: { abbreviation: string } };
    batch?: { batch_number: string } | null;
    performer?: UserRef;
}

export interface InventorySummary {
    medicines: number;
    out_of_stock: number;
    low_stock: number;
    expiring_90_days: number;
    expired_with_stock: number;
    stock_value: number;
    low_list: Pick<Medicine, "id" | "generic_name" | "brand_name" | "strength" | "reorder_level" | "available_stock">[];
    expiring_list: Batch[];
}

export interface Supplier {
    id: number;
    supplier_name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    is_active: boolean;
    purchases_count?: number;
}

export type PurchaseStatus = "draft" | "received" | "cancelled";

export interface PurchaseItem {
    id?: number;
    medicine_id: number;
    batch_number: string;
    manufacture_date: string | null;
    expiry_date: string | null;
    quantity: string | number;
    unit_cost: string | number;
    line_total?: string;
    medicine?: Pick<Medicine, "id" | "medicine_code" | "generic_name" | "brand_name" | "strength"> & { unit?: { abbreviation: string } };
}

export interface Purchase {
    id: number;
    purchase_number: string;
    supplier_id: number;
    supplier?: { id: number; supplier_name: string };
    supplier_invoice_number: string | null;
    purchase_date: string;
    status: PurchaseStatus;
    subtotal: string;
    discount_amount: string;
    tax_amount: string;
    total_amount: string;
    notes: string | null;
    received_at: string | null;
    items_count?: number;
    items?: PurchaseItem[];
    creator?: UserRef;
    receiver?: UserRef | null;
}

export interface Sale {
    id: number;
    sale_number: string;
    sale_at: string;
    status: "completed" | "cancelled";
    customer_name: string | null;
    customer_phone: string | null;
    patient?: { id: number; patient_number: string; full_name: string } | null;
    subtotal: string;
    discount_amount: string;
    total_amount: string;
    notes: string | null;
    items_count?: number;
    creator?: UserRef;
    items?: { id: number; quantity: string; unit_price: string; line_total: string; medicine: Medicine; batch?: { batch_number: string; expiry_date: string | null } }[];
}

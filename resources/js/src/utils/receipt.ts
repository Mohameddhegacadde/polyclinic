import { Invoice, METHOD_LABEL, Payment, TYPE_LABEL } from "../types/finance";
import { Sale } from "../types/pharmacy";
import { formatDateTime, formatMoney, formatNumber } from "./format";

const esc = (v: unknown) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Opens a print-ready 80mm receipt for a pharmacy sale in a new window. */
export const printSaleReceipt = (s: Sale, clinic = "PolyClinic") => {
    const customer = s.patient?.full_name ?? s.customer_name ?? "Walk-in customer";
    const rows = (s.items ?? [])
        .map((i) => {
            const name = [i.medicine.generic_name, i.medicine.strength].filter(Boolean).join(" ");
            return `<tr><td colspan="3" class="n">${esc(name)}</td></tr>
<tr><td>${esc(formatNumber(Number(i.quantity)))} ${esc(i.medicine.unit?.abbreviation ?? "")} × ${esc(formatMoney(Number(i.unit_price)))}</td><td></td><td class="r">${esc(formatMoney(Number(i.line_total)))}</td></tr>`;
        })
        .join("");
    const discount = Number(s.discount_amount) > 0 ? `<tr><td>Discount</td><td class="r">−${esc(formatMoney(Number(s.discount_amount)))}</td></tr>` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(s.sale_number)}</title>
<style>
*{box-sizing:border-box}body{font:12px/1.45 "Courier New",monospace;width:80mm;margin:0 auto;padding:10px;color:#000}
h1{font-size:16px;text-align:center;margin:0}.c{text-align:center}.m{color:#444}hr{border:0;border-top:1px dashed #000;margin:8px 0}
table{width:100%;border-collapse:collapse}td{padding:1px 0;vertical-align:top}.r{text-align:right}.n{font-weight:bold;padding-top:4px}
.t td{font-size:14px;font-weight:bold;padding-top:4px}.void{border:2px solid #000;text-align:center;font-weight:bold;margin:6px 0;padding:2px}
@media print{@page{margin:4mm}}
</style></head><body>
<h1>${esc(clinic)}</h1><div class="c m">Pharmacy receipt</div><hr>
<table><tr><td>Receipt</td><td class="r">${esc(s.sale_number)}</td></tr>
<tr><td>Date</td><td class="r">${esc(formatDateTime(s.sale_at))}</td></tr>
<tr><td>Customer</td><td class="r">${esc(customer)}</td></tr>
${s.customer_phone ? `<tr><td>Phone</td><td class="r">${esc(s.customer_phone)}</td></tr>` : ""}
${s.creator ? `<tr><td>Served by</td><td class="r">${esc(s.creator.name)}</td></tr>` : ""}</table>
${s.status === "cancelled" ? '<div class="void">CANCELLED</div>' : ""}<hr>
<table>${rows}</table><hr>
<table><tr><td>Subtotal</td><td class="r">${esc(formatMoney(Number(s.subtotal)))}</td></tr>${discount}
<tr class="t"><td>TOTAL</td><td class="r">${esc(formatMoney(Number(s.total_amount)))}</td></tr></table><hr>
<div class="c">Thank you — get well soon!</div>
<script>window.onload=function(){window.focus();window.print();}</script></body></html>`;
    const w = window.open("", "_blank", "width=380,height=640");
    if (!w) return false;
    w.document.open();
    w.document.write(html);
    w.document.close();
    return true;
};


const openPrint = (title: string, body: string) => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:0;padding:28px;max-width:760px;margin:0 auto}
h1{font-size:22px;margin:0}h2{font-size:15px;margin:0 0 6px;color:#0d6b70}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #12898c;padding-bottom:12px;margin-bottom:16px}
.m{color:#555}.r{text-align:right}table{width:100%;border-collapse:collapse}th{background:#eef7f6;text-align:left;padding:8px;font-size:12px}td{padding:8px;border-bottom:1px solid #e5eded;vertical-align:top}
.tot{margin-left:auto;width:260px;margin-top:14px}.tot td{border:0;padding:3px 8px}.big td{font-size:16px;font-weight:bold;border-top:2px solid #111}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;border:1px solid #12898c;color:#12898c;font-weight:bold;font-size:12px;text-transform:uppercase}.void{border-color:#c33;color:#c33}
.grid{display:flex;gap:30px;margin-bottom:16px}.grid div{flex:1}.foot{margin-top:30px;text-align:center;color:#777;font-size:12px}
@media print{@page{margin:12mm}body{padding:0}}
</style></head><body>${body}<script>window.onload=function(){window.focus();window.print();}</script></body></html>`;
    const w = window.open("", "_blank", "width=860,height=900");
    if (!w) return false;
    w.document.open();
    w.document.write(html);
    w.document.close();
    return true;
};

export const printInvoice = (inv: Invoice, clinic = "PolyClinic") => {
    const rows = (inv.items ?? [])
        .map((i) => `<tr><td>${esc(i.description)}</td><td class="r">${esc(formatNumber(Number(i.quantity)))}</td><td class="r">${esc(formatMoney(Number(i.unit_price)))}</td><td class="r">${esc(formatMoney(Number(i.line_total)))}</td></tr>`)
        .join("");
    const pays = (inv.allocations ?? [])
        .filter((a) => a.payment.status === "completed")
        .map((a) => `<tr><td>${esc(a.payment.receipt_number)}</td><td>${esc(formatDateTime(a.payment.payment_date))}</td><td>${esc(METHOD_LABEL[a.payment.payment_method] ?? a.payment.payment_method)}</td><td class="r">${esc(formatMoney(Number(a.allocated_amount)))}</td></tr>`)
        .join("");
    const void_ = inv.status === "void";
    return openPrint(
        `Invoice ${inv.invoice_number}`,
        `<div class="top"><div><h1>${esc(clinic)}</h1><div class="m">Invoice</div></div><div class="r"><h2>${esc(inv.invoice_number)}</h2><div class="m">${esc(formatDateTime(inv.issued_at))}</div><span class="badge ${void_ ? "void" : ""}">${esc(inv.status.replace("_", " "))}</span></div></div>
<div class="grid"><div><div class="m">Billed to</div><b>${esc(inv.patient?.full_name ?? "Walk-in customer")}</b>${inv.patient ? `<div class="m">${esc(inv.patient.patient_number)}${inv.patient.phone ? " · " + esc(inv.patient.phone) : ""}</div>` : ""}</div>
<div><div class="m">Type</div><b>${esc(TYPE_LABEL[inv.invoice_type] ?? inv.invoice_type)}</b>${inv.due_date ? `<div class="m">Due ${esc(inv.due_date.slice(0, 10))}</div>` : ""}</div></div>
<table><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td>Subtotal</td><td class="r">${esc(formatMoney(Number(inv.subtotal)))}</td></tr>
${Number(inv.discount_amount) > 0 ? `<tr><td>Discount</td><td class="r">−${esc(formatMoney(Number(inv.discount_amount)))}</td></tr>` : ""}
${Number(inv.tax_amount) > 0 ? `<tr><td>Tax</td><td class="r">${esc(formatMoney(Number(inv.tax_amount)))}</td></tr>` : ""}
<tr class="big"><td>Total</td><td class="r">${esc(formatMoney(Number(inv.total_amount)))}</td></tr>
<tr><td>Paid</td><td class="r">${esc(formatMoney(Number(inv.paid_amount)))}</td></tr><tr><td><b>Balance due</b></td><td class="r"><b>${esc(formatMoney(inv.balance))}</b></td></tr></table>
${pays ? `<h2 style="margin-top:22px">Payments</h2><table><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${pays}</tbody></table>` : ""}
${inv.notes ? `<p class="m">${esc(inv.notes)}</p>` : ""}<div class="foot">Thank you for choosing ${esc(clinic)}.</div>`
    );
};

export const printPayment = (p: Payment, clinic = "PolyClinic") => {
    const inv = p.allocations?.[0]?.invoice;
    return openPrint(
        `Receipt ${p.receipt_number}`,
        `<div class="top"><div><h1>${esc(clinic)}</h1><div class="m">Payment receipt</div></div><div class="r"><h2>${esc(p.receipt_number)}</h2><div class="m">${esc(formatDateTime(p.payment_date))}</div>${p.status === "reversed" ? '<span class="badge void">reversed</span>' : ""}</div></div>
<table><tr><td class="m">Received from</td><td><b>${esc(inv?.patient?.full_name ?? "Walk-in customer")}</b></td></tr>
<tr><td class="m">For invoice</td><td>${esc(inv?.invoice_number ?? "—")}</td></tr>
<tr><td class="m">Method</td><td>${esc(METHOD_LABEL[p.payment_method] ?? p.payment_method)}${p.transaction_reference ? " · Ref " + esc(p.transaction_reference) : ""}</td></tr>
<tr><td class="m">Received by</td><td>${esc(p.receiver?.name ?? "—")}</td></tr></table>
<table class="tot"><tr class="big"><td>Amount paid</td><td class="r">${esc(formatMoney(Number(p.amount)))}</td></tr></table>
<div class="foot">Thank you for choosing ${esc(clinic)}.</div>`
    );
};

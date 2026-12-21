import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { medicineLabel, PrescriptionStatusBadge, ROUTES, SEVERITY } from "../../components/clinical/labels";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import PageLoader from "../../components/ui/PageLoader";
import { pharmacyApi } from "../../services/pharmacy";
import { DispenseItem } from "../../types/pharmacy";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import { formatDate, formatDateTime, formatNumber, sexLabel } from "../../utils/format";

const num = (v: string | number | null | undefined) => Number(v ?? 0);

/** How many days until a date (negative = past). */
const daysTo = (d: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000) : null);

const DispensePrescription = () => {
    const { id } = useParams();
    const rxId = Number(id);
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const { data: rx, isLoading, isError, error } = useQuery({
        queryKey: ["pharmacy", "rx", rxId],
        queryFn: () => pharmacyApi.get(rxId),
        enabled: Number.isFinite(rxId),
    });

    const [qty, setQty] = useState<Record<number, string>>({});
    const [notes, setNotes] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});

    // Pre-fill each line with the most that can be given now (remaining, capped by stock).
    useEffect(() => {
        if (!rx) return;
        setQty(Object.fromEntries(rx.items.map((it) => [it.id, String(Math.min(it.quantity_remaining, num(it.medicine.available_stock)))])));
    }, [rx]);

    const lines = useMemo(() => (rx?.items ?? []).map((it) => ({ item: it, value: qty[it.id] ?? "" })), [rx, qty]);
    const toGive = lines.filter((l) => num(l.value) > 0);
    const closed = !!rx && !["pending", "processing", "partially_dispensed"].includes(rx.status);

    const dispense = useMutation({
        mutationFn: () => pharmacyApi.dispense(rxId, toGive.map((l) => ({ item_id: l.item.id, quantity: num(l.value) })), notes),
        onSuccess: (res) => {
            toast.success(res.message);
            queryClient.invalidateQueries({ queryKey: ["pharmacy"] });
            queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
            queryClient.invalidateQueries({ queryKey: ["inventory"] });
            queryClient.invalidateQueries({ queryKey: ["medicines"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            setErrors({});
            if (res.status === "dispensed") navigate("/pharmacy/queue");
        },
        onError: (err) => {
            setErrors(fieldErrors(err));
            const f = fieldErrors(err);
            if (f.lines || !Object.keys(f).length) toast.error(f.lines ?? errorMessage(err));
        },
    });

    if (isLoading) return <PageLoader />;
    if (isError || !rx)
        return (
            <>
                <PageHeader title="Dispense" crumbs={["Pharmacy", "Prescription Queue", "Dispense"]} />
                <div className="card">
                    <EmptyState icon="icon-circle-alert" title="Prescription unavailable" message={errorMessage(error)} />
                </div>
            </>
        );

    const visit = rx.consultation.visit;
    const p = visit.patient;
    const drugAllergies = rx.allergies;

    // Allergy warning per medicine (name match or linked medicine), mirroring the doctor's check.
    const conflict = (it: DispenseItem) =>
        drugAllergies.find((a) => a.medicine_id === it.medicine_id || [it.medicine.generic_name, it.medicine.brand_name ?? ""].some((n) => n && (n.toLowerCase().includes(a.allergen.toLowerCase()) || a.allergen.toLowerCase().includes(n.toLowerCase()))));

    return (
        <>
            <PageHeader
                title={`Dispense ${rx.prescription_number}`}
                crumbs={["Pharmacy", "Prescription Queue", rx.prescription_number]}
                actions={
                    <Link to="/pharmacy/queue" className="btn btn-white">
                        <i className="icon-arrow-left me-1" />
                        Back to Queue
                    </Link>
                }
            />

            <div className="card">
                <div className="card-body">
                    <div className="row g-3 align-items-center">
                        <div className="col-lg-4">
                            <span className="d-block fs-12 text-muted">Patient</span>
                            <span className="fw-semibold fs-16 text-dark">{p.full_name}</span>
                            <span className="d-block fs-12 text-muted">
                                {p.patient_number} · {sexLabel(p.sex)}
                            </span>
                        </div>
                        <div className="col-lg-3 col-6">
                            <span className="d-block fs-12 text-muted">Prescribed by</span>
                            {rx.consultation.doctor.user.name}
                            <span className="d-block fs-12 text-muted">{formatDateTime(rx.submitted_at ?? rx.prescribed_at)}</span>
                        </div>
                        <div className="col-lg-2 col-6">
                            <span className="d-block fs-12 text-muted">Visit</span>
                            {visit.visit_number}
                        </div>
                        <div className="col-lg-3 text-lg-end">
                            <PrescriptionStatusBadge status={rx.status} />
                        </div>
                    </div>
                    {drugAllergies.length > 0 && (
                        <div className="alert alert-danger d-flex align-items-start gap-2 mt-3 mb-0 py-2" role="alert">
                            <i className="icon-triangle-alert fs-18 mt-1" />
                            <div>
                                <strong>Allergies:</strong>{" "}
                                {drugAllergies.map((a, i) => (
                                    <span key={a.id}>
                                        {i > 0 && ", "}
                                        <span className="fw-semibold">{a.allergen}</span>
                                        <span className="fs-12"> ({SEVERITY[a.severity as keyof typeof SEVERITY]?.[0] ?? a.severity}{a.reaction ? ` · ${a.reaction}` : ""})</span>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="card mt-4">
                <div className="card-header d-flex align-items-center justify-content-between">
                    <h5 className="card-title mb-0">Medicines</h5>
                    <span className="fs-12 text-muted">Stock is taken from the batch that expires first. Expired batches are never used.</span>
                </div>
                <div className="table-responsive">
                    <table className="table mb-0 align-middle">
                        <thead className="table-light">
                            <tr>
                                <th>Medicine</th>
                                <th>Directions</th>
                                <th className="text-end">Prescribed</th>
                                <th className="text-end">Given</th>
                                <th className="text-end">In stock</th>
                                <th style={{ width: 150 }}>Dispense now</th>
                            </tr>
                        </thead>
                        <tbody>
                            {lines.map(({ item: it, value }) => {
                                const stock = num(it.medicine.available_stock);
                                const max = Math.min(it.quantity_remaining, stock);
                                const err = errors[`lines.${toGive.findIndex((l) => l.item.id === it.id)}.quantity`];
                                const warn = conflict(it);
                                const unit = it.medicine.unit?.abbreviation;
                                const done = it.quantity_remaining <= 0;
                                return (
                                    <tr key={it.id} className={done ? "opacity-50" : ""}>
                                        <td>
                                            <span className="fw-medium text-dark">{medicineLabel(it.medicine)}</span>
                                            {warn && (
                                                <span className="d-block fs-12 text-danger">
                                                    <i className="icon-triangle-alert me-1" />
                                                    Matches allergy: {warn.allergen}
                                                </span>
                                            )}
                                            {it.batches.length > 0 && !done && (
                                                <span className="d-block fs-12 text-muted">
                                                    {it.batches.slice(0, 3).map((b, k) => {
                                                        const d = daysTo(b.expiry_date);
                                                        return (
                                                            <span key={b.id} className={`me-2 ${d !== null && d <= 90 ? "text-warning" : ""}`}>
                                                                {k === 0 && <i className="icon-circle-arrow-right me-1" />}
                                                                {b.batch_number} · {formatNumber(num(b.quantity_on_hand))} · exp {formatDate(b.expiry_date)}
                                                            </span>
                                                        );
                                                    })}
                                                </span>
                                            )}
                                        </td>
                                        <td className="fs-13">
                                            {[it.dose, ROUTES[it.route ?? ""] ?? it.route, it.frequency, it.duration].filter(Boolean).join(" · ")}
                                            {it.instructions && <span className="d-block fs-12 text-muted">{it.instructions}</span>}
                                        </td>
                                        <td className="text-end pc-nowrap">
                                            {formatNumber(num(it.quantity_prescribed))} {unit}
                                        </td>
                                        <td className="text-end pc-nowrap">{formatNumber(it.quantity_dispensed)}</td>
                                        <td className={`text-end pc-nowrap ${stock < it.quantity_remaining ? "text-danger fw-medium" : ""}`}>{formatNumber(stock)}</td>
                                        <td>
                                            {done ? (
                                                <span className="badge badge-soft-success">
                                                    <i className="icon-check me-1" />
                                                    Complete
                                                </span>
                                            ) : (
                                                <>
                                                    <div className="input-group input-group-sm">
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            max={max}
                                                            step="any"
                                                            className={`form-control text-end${err ? " is-invalid" : ""}`}
                                                            value={value}
                                                            disabled={closed || stock <= 0}
                                                            aria-label={`Quantity of ${it.medicine.generic_name}`}
                                                            onKeyDown={blockSignKeys}
                                                            onChange={(e) => setQty((s) => ({ ...s, [it.id]: clampInput(e.target.value, 0, max) }))}
                                                        />
                                                        <button type="button" className="btn btn-outline-light border" disabled={closed || stock <= 0} onClick={() => setQty((s) => ({ ...s, [it.id]: String(max) }))} title="Fill the most possible">
                                                            Max
                                                        </button>
                                                    </div>
                                                    {stock <= 0 ? <div className="fs-12 text-danger mt-1">Out of stock</div> : err ? <div className="invalid-feedback d-block">{err}</div> : <div className="fs-12 text-muted mt-1">of {formatNumber(it.quantity_remaining)} left</div>}
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {!closed && (
                    <div className="card-footer d-flex flex-wrap align-items-center gap-3">
                        <input className="form-control" style={{ maxWidth: 360 }} placeholder="Note for this hand-out (optional)" value={notes} maxLength={255} onChange={(e) => setNotes(e.target.value)} />
                        <span className="ms-auto fs-13 text-muted">
                            {toGive.length === 0 ? "Enter a quantity to dispense" : `${toGive.length} medicine${toGive.length > 1 ? "s" : ""} will be dispensed`}
                        </span>
                        <button type="button" className="btn btn-primary" disabled={dispense.isPending || toGive.length === 0} onClick={() => dispense.mutate()}>
                            {dispense.isPending ? <span className="spinner-border spinner-border-sm me-2" /> : <i className="icon-package-check me-2" />}
                            Dispense
                        </button>
                    </div>
                )}
            </div>

            {rx.dispensings.length > 0 && (
                <div className="card mt-4">
                    <div className="card-header">
                        <h5 className="card-title mb-0">Dispensing history</h5>
                    </div>
                    <div className="card-body">
                        {rx.dispensings.map((d) => (
                            <div key={d.id} className="d-flex flex-wrap gap-3 py-2 border-bottom">
                                <div style={{ minWidth: 190 }}>
                                    <span className="fw-medium text-dark">{d.dispensing_number}</span>
                                    <span className="d-block fs-12 text-muted">
                                        {formatDateTime(d.dispensed_at)} · {d.dispenser?.name}
                                    </span>
                                </div>
                                <div className="fs-13">
                                    {d.items.map((di) => {
                                        const it = rx.items.find((x) => x.id === di.prescription_item_id);
                                        return (
                                            <div key={di.id}>
                                                {formatNumber(num(di.quantity_dispensed))} × {it?.medicine.generic_name} <span className="text-muted">(batch {di.batch?.batch_number})</span>
                                            </div>
                                        );
                                    })}
                                    {d.notes && <div className="text-muted fs-12">{d.notes}</div>}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </>
    );
};

export default DispensePrescription;

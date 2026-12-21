import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import DataTable, { Column } from "../../components/ui/DataTable";
import DateRangePicker from "../../components/ui/DateRangePicker";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { inventoryApi } from "../../services/pharmacy";
import { StockMovement } from "../../types/pharmacy";
import { errorMessage } from "../../utils/apiError";
import { addDays, formatDateTime, formatNumber, localDate } from "../../utils/format";
import SearchSelect from "../../components/ui/SearchSelect";

const TYPES: Record<string, [string, string]> = {
    purchase_in: ["Stock received", "success"],
    dispense_out: ["Dispensed", "primary"],
    sale_out: ["Sold", "primary"],
    adjustment_in: ["Adjusted +", "info"],
    adjustment_out: ["Adjusted −", "warning"],
    expired_out: ["Expired", "danger"],
    return_in: ["Returned", "info"],
    opening: ["Opening stock", "secondary"],
};

const StockMovements = () => {
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [type, setType] = useState("");
    const [from, setFrom] = useState(addDays(today, -30));
    const [to, setTo] = useState(today);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 20, q, type, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["inventory", "movements", params],
        queryFn: () => inventoryApi.movements(params),
        placeholderData: keepPreviousData,
    });
    const reset = <T,>(set: (v: T) => void) => (v: T) => {
        set(v);
        setPage(1);
    };

    const columns: Column<StockMovement>[] = [
        { key: "at", header: "When", className: "pc-nowrap", render: (m) => formatDateTime(m.movement_at) },
        {
            key: "med",
            header: "Medicine",
            render: (m) => (
                <div>
                    <span className="fw-medium text-dark">{m.medicine?.generic_name} {m.medicine?.strength}</span>
                    {m.batch && <span className="d-block fs-12 text-muted">Batch {m.batch.batch_number}</span>}
                </div>
            ),
        },
        { key: "type", header: "Type", render: (m) => { const [l, t] = TYPES[m.movement_type] ?? [m.movement_type, "secondary"]; return <span className={`badge badge-soft-${t}`}>{l}</span>; } },
        {
            key: "qty",
            header: "Quantity",
            className: "text-end pc-nowrap",
            render: (m) => {
                const inn = Number(m.quantity_in);
                const out = Number(m.quantity_out);
                return inn > 0 ? <span className="text-success fw-medium">+{formatNumber(inn)}</span> : <span className="text-danger fw-medium">−{formatNumber(out)}</span>;
            },
        },
        { key: "by", header: "By", render: (m) => m.performer?.name ?? "—" },
        { key: "note", header: "Note", render: (m) => <span className="text-muted fs-13">{m.notes ?? ""}</span> },
    ];

    return (
        <>
            <PageHeader
                title="Stock Movements"
                crumbs={["Pharmacy", "Stock Movements"]}
                actions={
                    <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                        <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                    </button>
                }
            />
            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon"><i className="icon-search" /></span>
                                <input type="search" className="form-control" placeholder="Medicine name" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-xl-4 col-md-6">
                            <label className="form-label fs-13 mb-1">Date range</label>
                            <DateRangePicker from={from} to={to} max={localDate()} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} />
                        </div>
                        <div className="col-xl-3 col-md-4">
                            <label className="form-label fs-13 mb-1">Type</label>
                            <SearchSelect className="form-select" value={type} onChange={(e) => reset(setType)(e.target.value)}>
                                <option value="">All movements</option>
                                {Object.entries(TYPES).map(([v, [l]]) => (
                                    <option key={v} value={v}>{l}</option>
                                ))}
                            </SearchSelect>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(m) => m.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle="No stock movements"
                        emptyMessage="Every receipt, dispensing and adjustment is recorded here."
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
        </>
    );
};

export default StockMovements;

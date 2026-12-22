import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import Field, { invalid } from "../../components/reception/Field";
import ReasonModal from "../../components/reception/ReasonModal";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import DatePicker from "../../components/ui/DatePicker";
import DateRangePicker from "../../components/ui/DateRangePicker";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import StatCard from "../../components/ui/StatCard";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { ExpenseInput, expensesApi } from "../../services/finance";
import { Expense, ExpenseCategory, METHOD_LABEL } from "../../types/finance";
import { errorMessage, fieldErrors } from "../../utils/apiError";
import { addDays, formatDate, formatMoney, localDate } from "../../utils/format";
import { blockSignKeys, clampInput } from "../../utils/numeric";
import SearchSelect from "../../components/ui/SearchSelect";

const Expenses = () => {
    const [tab, setTab] = useState<"expenses" | "categories">("expenses");
    return (
        <>
            <PageHeader title="Expenses" crumbs={["Finance", "Expenses"]} />
            <ul className="nav pc-tabs mb-3">
                <li><button type="button" className={`pc-tab${tab === "expenses" ? " active" : ""}`} onClick={() => setTab("expenses")}><i className="icon-hand-coins" />Expenses</button></li>
                <li><button type="button" className={`pc-tab${tab === "categories" ? " active" : ""}`} onClick={() => setTab("categories")}><i className="icon-layout-grid" />Categories</button></li>
            </ul>
            {tab === "expenses" ? <ExpenseList /> : <Categories />}
        </>
    );
};

const ExpenseList = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage expenses");
    const today = localDate();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [from, setFrom] = useState(addDays(today, -30));
    const [to, setTo] = useState(today);
    const [editing, setEditing] = useState<Expense | "new" | null>(null);
    const [voiding, setVoiding] = useState<Expense | null>(null);
    const [err, setErr] = useState<string>();
    const q = useDebounce(search.trim());

    const cats = useQuery({ queryKey: ["expenses", "categories"], queryFn: expensesApi.categories });
    const params = { page, per_page: 15, q, category_id: category, date_from: from, date_to: to };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({ queryKey: ["expenses", "list", params], queryFn: () => expensesApi.list(params), placeholderData: keepPreviousData });
    const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
    const refresh = () => ["expenses", "finance"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

    const doVoid = useMutation({
        mutationFn: (reason: string) => expensesApi.void(voiding!.id, reason),
        onSuccess: () => { toast.success("Expense voided"); setVoiding(null); refresh(); },
        onError: (e) => setErr(fieldErrors(e).reason ?? errorMessage(e)),
    });

    const columns: Column<Expense>[] = [
        { key: "no", header: "No.", className: "pc-nowrap", render: (x) => <span className="fw-medium text-primary">{x.expense_number}</span> },
        { key: "date", header: "Date", className: "pc-nowrap", render: (x) => formatDate(x.expense_date) },
        { key: "desc", header: "Description", render: (x) => <span className={x.status === "void" ? "text-decoration-line-through text-muted" : "fw-medium text-dark"}>{x.description}</span> },
        { key: "cat", header: "Category", render: (x) => <span className="badge badge-soft-info">{x.category?.category_name}</span> },
        { key: "method", header: "Paid by", render: (x) => METHOD_LABEL[x.payment_method] ?? x.payment_method },
        { key: "amt", header: "Amount", className: "text-end pc-nowrap", render: (x) => <span className="fw-medium">{formatMoney(Number(x.amount))}</span> },
        { key: "status", header: "Status", render: (x) => (x.status === "posted" ? <span className="badge badge-soft-success">Posted</span> : <span className="badge badge-soft-danger">Void</span>) },
        {
            key: "actions", header: "Actions", className: "text-end",
            render: (x) => (
                <RowActions actions={[
                    { label: "Edit expense", icon: "icon-pencil", tone: "edit", hidden: !canManage || x.status === "void", onClick: () => setEditing(x) },
                    { label: "Void expense", icon: "icon-ban", tone: "danger", hidden: !canManage || x.status === "void", onClick: () => { setErr(undefined); setVoiding(x); } },
                ]} />
            ),
        },
    ];

    return (
        <>
            <div className="row">
                <div className="col-md-4 d-flex"><StatCard label="Total expenses" value={formatMoney(data?.total_posted ?? 0)} icon="icon-hand-coins" tone="danger" hint="Posted, in the selected range" /></div>
                <div className="col-md-4 d-flex"><StatCard label="Records" value={data?.total ?? 0} icon="icon-receipt" tone="primary" hint="Matching your filters" /></div>
            </div>
            <div className="card mt-4">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-xl-3 col-md-6"><label className="form-label fs-13 mb-1">Search</label><div className="input-icon input-icon-start position-relative"><span className="input-icon-addon"><i className="icon-search" /></span><input type="search" className="form-control" placeholder="Description or number" value={search} onChange={(e) => reset(setSearch)(e.target.value)} /></div></div>
                        <div className="col-xl-4 col-md-6"><label className="form-label fs-13 mb-1">Date range</label><DateRangePicker from={from} to={to} max={today} onChange={(a, b) => { reset(setFrom)(a); reset(setTo)(b); }} /></div>
                        <div className="col-xl-2 col-md-4"><label className="form-label fs-13 mb-1">Category</label><SearchSelect className="form-select" value={category} onChange={(e) => reset(setCategory)(e.target.value)}><option value="">All</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}</SearchSelect></div>
                        <div className="col-xl-3 col-md-8 d-flex justify-content-end gap-2">
                            <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh"><i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} /></button>
                            {canManage && <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}><i className="icon-circle-plus me-1" />Add Expense</button>}
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable columns={columns} rows={data?.data ?? []} rowKey={(x) => x.id} loading={isLoading} error={isError ? errorMessage(error) : null} emptyTitle="No expenses yet" emptyMessage="Record rent, utilities, salaries and other clinic costs."
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />} />
                </div>
            </div>
            <ExpenseModal target={editing} categories={cats.data ?? []} onClose={() => setEditing(null)} onSaved={refresh} />
            <ReasonModal open={!!voiding} title="Void Expense" description="A voided expense no longer counts in reports." confirmLabel="Void expense" submitting={doVoid.isPending} error={err} onClose={() => setVoiding(null)} onConfirm={(r) => doVoid.mutate(r)} />
        </>
    );
};

const blank = (): ExpenseInput => ({ category_id: "", expense_date: localDate(), description: "", amount: "", payment_method: "cash" });

const ExpenseModal = ({ target, categories, onClose, onSaved }: { target: Expense | "new" | null; categories: ExpenseCategory[]; onClose: () => void; onSaved: () => void }) => {
    const [f, setF] = useState<ExpenseInput>(blank());
    const [errors, setErrors] = useState<Record<string, string>>({});
    useEffect(() => {
        setErrors({});
        setF(target && target !== "new" ? { category_id: target.category?.id ?? "", expense_date: target.expense_date.slice(0, 10), description: target.description, amount: String(Number(target.amount)), payment_method: target.payment_method } : blank());
    }, [target]);

    const save = useMutation({
        mutationFn: () => (target === "new" ? expensesApi.create(f) : expensesApi.update((target as Expense).id, f)),
        onSuccess: () => { toast.success(target === "new" ? "Expense recorded" : "Expense updated"); onSaved(); onClose(); },
        onError: (e) => { const x = fieldErrors(e); setErrors(x); if (!Object.keys(x).length) toast.error(errorMessage(e)); },
    });
    const set = <K extends keyof ExpenseInput>(k: K, v: ExpenseInput[K]) => setF((s) => ({ ...s, [k]: v }));
    const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); save.mutate(); };

    return (
        <Modal open={target !== null} title={target === "new" ? "Add Expense" : "Edit Expense"} onClose={onClose}
            footer={<><button type="button" className="btn btn-white" onClick={onClose}>Cancel</button><button type="submit" form="exp-form" className="btn btn-primary" disabled={save.isPending}>{save.isPending && <span className="spinner-border spinner-border-sm me-2" />}Save</button></>}>
            <form id="exp-form" onSubmit={submit} noValidate>
                <Field label="Description" required error={errors.description}><input className={`form-control${invalid(errors.description)}`} placeholder="e.g. December rent" value={f.description} onChange={(e) => set("description", e.target.value)} autoFocus /></Field>
                <div className="row">
                    <Field label="Category" required error={errors.category_id} className="col-md-6 mb-3"><SearchSelect className={`form-select${invalid(errors.category_id)}`} value={f.category_id} onChange={(e) => set("category_id", e.target.value ? Number(e.target.value) : "")}><option value="">Select category…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}</SearchSelect></Field>
                    <Field label="Date" required error={errors.expense_date} className="col-md-6 mb-3"><DatePicker max={localDate()} placeholder="Select date" invalid={!!errors.expense_date} value={f.expense_date} onChange={(v) => set("expense_date", v)} /></Field>
                    <Field label="Amount" required error={errors.amount} className="col-md-6 mb-3"><input type="number" min={0} step="0.01" className={`form-control${invalid(errors.amount)}`} placeholder="0.00" value={f.amount} onKeyDown={blockSignKeys} onChange={(e) => set("amount", clampInput(e.target.value))} /></Field>
                    <Field label="Paid by" required error={errors.payment_method} className="col-md-6 mb-3"><SearchSelect className="form-select" value={f.payment_method} onChange={(e) => set("payment_method", e.target.value)}>{Object.entries(METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SearchSelect></Field>
                </div>
            </form>
        </Modal>
    );
};

const Categories = () => {
    const qc = useQueryClient();
    const { hasPermission } = usePermission();
    const canManage = hasPermission("manage expenses");
    const [editing, setEditing] = useState<ExpenseCategory | "new" | null>(null);
    const [deleting, setDeleting] = useState<ExpenseCategory | null>(null);
    const { data, isLoading } = useQuery({ queryKey: ["expenses", "categories"], queryFn: expensesApi.categories });
    const remove = useMutation({
        mutationFn: (id: number) => expensesApi.removeCategory(id),
        onSuccess: () => { toast.success("Category deleted"); setDeleting(null); qc.invalidateQueries({ queryKey: ["expenses"] }); },
        onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
    });
    const columns: Column<ExpenseCategory>[] = [
        { key: "n", header: "Category", render: (c) => <span className="fw-medium text-dark">{c.category_name}</span> },
        { key: "d", header: "Description", render: (c) => c.description || <span className="text-muted">—</span> },
        { key: "c", header: "Expenses", className: "text-center", render: (c) => c.expenses_count ?? 0 },
        { key: "a", header: "Actions", className: "text-end", render: (c) => <RowActions actions={[{ label: "Edit category", icon: "icon-pencil", tone: "edit", hidden: !canManage, onClick: () => setEditing(c) }, { label: "Delete category", icon: "icon-trash-2", tone: "danger", hidden: !canManage, onClick: () => setDeleting(c) }]} /> },
    ];
    return (
        <>
            <div className="card">
                <div className="card-header d-flex justify-content-between align-items-center"><div><h5 className="card-title mb-0">Expense categories</h5><span className="fs-12 text-muted">Group costs so reports show where money goes.</span></div>{canManage && <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing("new")}><i className="icon-plus me-1" />Add</button>}</div>
                <div className="card-body p-0"><DataTable columns={columns} rows={data ?? []} rowKey={(c) => c.id} loading={isLoading} emptyTitle="No categories" emptyMessage="Add the first category." /></div>
            </div>
            <CategoryModal target={editing} onClose={() => setEditing(null)} />
            <ConfirmModal open={!!deleting} title="Delete category" message={<>Delete <strong>{deleting?.category_name}</strong>? A category with expenses cannot be deleted.</>} confirmLabel="Delete" submitting={remove.isPending} onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting.id)} />
        </>
    );
};

const CategoryModal = ({ target, onClose }: { target: ExpenseCategory | "new" | null; onClose: () => void }) => {
    const qc = useQueryClient();
    const [name, setName] = useState("");
    const [desc, setDesc] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    useEffect(() => { setErrors({}); setName(target && target !== "new" ? target.category_name : ""); setDesc(target && target !== "new" ? target.description ?? "" : ""); }, [target]);
    const save = useMutation({
        mutationFn: () => (target === "new" ? expensesApi.addCategory(name, desc) : expensesApi.updateCategory((target as ExpenseCategory).id, name, desc)),
        onSuccess: () => { toast.success("Category saved"); qc.invalidateQueries({ queryKey: ["expenses"] }); onClose(); },
        onError: (e) => { const x = fieldErrors(e); setErrors(x); if (!Object.keys(x).length) toast.error(errorMessage(e)); },
    });
    return (
        <Modal open={target !== null} title={target === "new" ? "Add Category" : "Edit Category"} size="sm" onClose={onClose}
            footer={<><button type="button" className="btn btn-white" onClick={onClose}>Cancel</button><button type="submit" form="ecat-form" className="btn btn-primary" disabled={save.isPending || !name.trim()}>Save</button></>}>
            <form id="ecat-form" onSubmit={(e) => { e.preventDefault(); setErrors({}); save.mutate(); }} noValidate>
                <Field label="Category name" required error={errors.category_name}><input className={`form-control${invalid(errors.category_name)}`} placeholder="e.g. Utilities" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
                <Field label="Description" className="mb-0"><input className="form-control" placeholder="Optional" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
            </form>
        </Modal>
    );
};

export default Expenses;

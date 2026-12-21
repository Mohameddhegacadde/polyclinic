import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import PatientFormModal from "../../components/reception/PatientFormModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { usePermission } from "../../hooks/usePermission";
import { patientsApi } from "../../services/reception";
import { Patient } from "../../types/reception";
import { errorMessage } from "../../utils/apiError";
import { formatDate, sexLabel } from "../../utils/format";
import ConfirmModal from "../../components/ui/ConfirmModal";
import RowActions from "../../components/ui/RowActions";

const PatientList = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermission();
    const queryClient = useQueryClient();
    const [editing, setEditing] = useState<Patient | null>(null);
    const [deleting, setDeleting] = useState<Patient | null>(null);
    const remove = useMutation({
        mutationFn: (id: number) => patientsApi.remove(id),
        onSuccess: () => {
            toast.success("Patient deleted");
            setDeleting(null);
            queryClient.invalidateQueries({ queryKey: ["patients"] });
        },
        onError: (err) => {
            toast.error(errorMessage(err));
            setDeleting(null);
        },
    });
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("active");
    const [sex, setSex] = useState("");
    const [creating, setCreating] = useState(false);
    const q = useDebounce(search.trim());

    const params = { page, per_page: 15, q, status, sex };
    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: ["patients", "list", params],
        queryFn: () => patientsApi.list(params),
        placeholderData: keepPreviousData,
    });

    const reset = <T,>(setter: (v: T) => void) => (v: T) => {
        setter(v);
        setPage(1);
    };
    const hasFilters = !!(search || sex || status !== "active");

    const columns: Column<Patient>[] = [
        { key: "number", header: "Patient No.", className: "pc-nowrap", render: (p) => <span className="fw-medium text-primary">{p.patient_number}</span> },
        {
            key: "name",
            header: "Name",
            render: (p) => (
                <div>
                    <span className="fw-medium text-dark">{p.full_name}</span>
                    {!p.is_active && <span className="badge badge-soft-secondary ms-2">Inactive</span>}
                </div>
            ),
        },
        { key: "sex", header: "Sex", render: (p) => sexLabel(p.sex) },
        { key: "age", header: "Age", className: "pc-nowrap", render: (p) => (p.age ?? "—") },
        { key: "phone", header: "Phone", className: "pc-nowrap", render: (p) => p.phone ?? "—" },
        { key: "registered", header: "Registered", className: "pc-nowrap", render: (p) => formatDate(p.registered_at) },
        {
            key: "actions",
            header: "Actions",
            className: "text-end",
            render: (p) => (
                <RowActions
                    actions={[
                        { label: "View profile", icon: "icon-eye", onClick: () => navigate(`/patients/${p.id}`) },
                        { label: "Edit patient", icon: "icon-pencil", tone: "edit", hidden: !hasPermission("edit patients"), onClick: () => setEditing(p) },
                        { label: "Delete patient", icon: "icon-trash-2", tone: "danger", hidden: !hasPermission("delete patients"), onClick: () => setDeleting(p) },
                    ]}
                />
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Patients"
                crumbs={["Reception", "Patients"]}
                actions={
                    <>
                        <button type="button" className="btn btn-icon btn-outline-light shadow" onClick={() => refetch()} disabled={isFetching} title="Refresh" aria-label="Refresh">
                            <i className={`icon-refresh-ccw${isFetching ? " spin" : ""}`} />
                        </button>
                        {hasPermission("create patients") && (
                            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                                <i className="icon-user-plus me-1" />
                                Register Patient
                            </button>
                        )}
                    </>
                }
            />

            <div className="card">
                <div className="card-header">
                    <div className="row g-2 align-items-end">
                        <div className="col-lg-5 col-md-6">
                            <label className="form-label fs-13 mb-1">Search</label>
                            <div className="input-icon input-icon-start position-relative">
                                <span className="input-icon-addon">
                                    <i className="icon-search" />
                                </span>
                                <input type="search" className="form-control" placeholder="Name, phone or patient number" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                            </div>
                        </div>
                        <div className="col-lg-2 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">Status</label>
                            <select className="form-select" value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                                <option value="">All</option>
                            </select>
                        </div>
                        <div className="col-lg-2 col-md-3 col-6">
                            <label className="form-label fs-13 mb-1">Sex</label>
                            <select className="form-select" value={sex} onChange={(e) => reset(setSex)(e.target.value)}>
                                <option value="">All</option>
                                <option value="female">Female</option>
                                <option value="male">Male</option>
                                <option value="other">Other</option>
                                <option value="unknown">Unknown</option>
                            </select>
                        </div>
                        <div className="col-lg-3 col-md-4">
                            <button
                                type="button"
                                className="btn btn-white w-100"
                                disabled={!hasFilters}
                                onClick={() => {
                                    setSearch("");
                                    setStatus("active");
                                    setSex("");
                                    setPage(1);
                                }}
                            >
                                <i className="icon-x me-1" />
                                Clear
                            </button>
                        </div>
                    </div>
                </div>
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(p) => p.id}
                        loading={isLoading}
                        error={isError ? errorMessage(error) : null}
                        emptyTitle={hasFilters ? "No patients match your filters" : "No patients registered yet"}
                        emptyMessage={hasFilters ? undefined : "Registered patients will appear here."}
                        onRowClick={(p) => navigate(`/patients/${p.id}`)}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>

            <PatientFormModal open={creating} onClose={() => setCreating(false)} onSaved={(p) => navigate(`/patients/${p.id}`)} />
            <PatientFormModal open={!!editing} patient={editing} onClose={() => setEditing(null)} onSaved={() => queryClient.invalidateQueries({ queryKey: ["patients"] })} />
            <ConfirmModal
                open={!!deleting}
                title="Delete patient"
                message={<>Delete <strong>{deleting?.full_name}</strong>? Patients in the queue or with upcoming appointments cannot be deleted.</>}
                confirmLabel="Delete"
                submitting={remove.isPending}
                onClose={() => setDeleting(null)}
                onConfirm={() => deleting && remove.mutate(deleting.id)}
            />
        </>
    );
};

export default PatientList;

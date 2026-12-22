import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import ConfirmModal from "../../components/ui/ConfirmModal";
import DataTable, { Column } from "../../components/ui/DataTable";
import PageHeader from "../../components/ui/PageHeader";
import SettingsTabs from "../../components/layout/SettingsTabs";
import Pagination from "../../components/ui/Pagination";
import RowActions from "../../components/ui/RowActions";
import { TrashRow, trashApi } from "../../services/admin";
import { errorMessage } from "../../utils/apiError";
import { formatDateTime } from "../../utils/format";

const Trash = () => {
    const qc = useQueryClient();
    const [type, setType] = useState("patients");
    const [page, setPage] = useState(1);
    const [deleting, setDeleting] = useState<TrashRow | null>(null);

    const summary = useQuery({ queryKey: ["trash", "summary"], queryFn: trashApi.summary });
    const list = useQuery({ queryKey: ["trash", "list", type, page], queryFn: () => trashApi.list(type, page), placeholderData: keepPreviousData });
    useEffect(() => setPage(1), [type]);

    const refresh = () => ["trash", "patients", "doctors", "medicines", "suppliers", "inventory", "admin"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    const restore = useMutation({
        mutationFn: (id: number) => trashApi.restore(type, id),
        onSuccess: () => { toast.success("Restored"); refresh(); },
        onError: (e) => toast.error(errorMessage(e)),
    });
    const purge = useMutation({
        mutationFn: (id: number) => trashApi.remove(type, id),
        onSuccess: () => { toast.success("Permanently deleted"); setDeleting(null); refresh(); },
        onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
    });

    const columns: Column<TrashRow>[] = [
        { key: "title", header: "Record", render: (r) => <div><span className="fw-medium text-dark">{r.title}</span>{r.subtitle && <span className="d-block fs-12 text-muted">{r.subtitle}</span>}</div> },
        { key: "at", header: "Deleted", className: "pc-nowrap", render: (r) => formatDateTime(r.deleted_at) },
        {
            key: "actions", header: "Actions", className: "text-end",
            render: (r) => (
                <RowActions actions={[
                    { label: "Restore", icon: "icon-undo-2", tone: "edit", onClick: () => restore.mutate(r.id) },
                    { label: "Delete forever", icon: "icon-trash-2", tone: "danger", onClick: () => setDeleting(r) },
                ]} />
            ),
        },
    ];

    const data = list.data;
    const label = summary.data?.find((s) => s.type === type)?.label ?? "records";

    return (
        <>
            <PageHeader title="Trash" crumbs={["Settings", "Trash"]} />
            <SettingsTabs />
            <div className="d-flex flex-wrap gap-2 mb-3">
                {(summary.data ?? []).map((s) => (
                    <button key={s.type} type="button" className={`pc-tab${type === s.type ? " active" : ""}`} style={{ background: type === s.type ? undefined : "#fff", border: "1px solid #e3ecec" }} onClick={() => setType(s.type)}>
                        {s.label}<span className="pc-tab-count">{s.count}</span>
                    </button>
                ))}
            </div>
            <div className="card">
                <div className="card-body p-0">
                    <DataTable
                        columns={columns}
                        rows={data?.data ?? []}
                        rowKey={(r) => r.id}
                        loading={list.isLoading}
                        error={list.isError ? errorMessage(list.error) : null}
                        emptyTitle="Trash is empty"
                        emptyMessage={`Deleted ${label.toLowerCase()} appear here and can be restored.`}
                        footer={data && <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} from={data.from} to={data.to} onChange={setPage} />}
                    />
                </div>
            </div>
            <ConfirmModal open={!!deleting} title="Delete forever" message={<>Permanently delete <strong>{deleting?.title}</strong>? This cannot be undone.</>} confirmLabel="Delete forever" submitting={purge.isPending} onClose={() => setDeleting(null)} onConfirm={() => deleting && purge.mutate(deleting.id)} />
        </>
    );
};

export default Trash;
